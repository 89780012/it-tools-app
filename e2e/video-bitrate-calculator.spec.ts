import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'video-bitrate-calculator'
const path = `/tools/${id}`

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.videoBitrate, content: messages.tools[id], shared }
}

async function dismissNoticeboard(page: Page) {
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

async function checkWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

test('desktop keyboard search, active category, both calculation modes and export', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  const routeChunks: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) routeChunks.push(pathname)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await dismissNoticeboard(page)
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(routeChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('encoding export audio')
  await dialog.locator(`a[href="${path}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await expect(sidebar.getByTestId('sidebar-browse-image')).toBeVisible()
  expect(routeChunks).toHaveLength(1)

  const tool = page.locator(`[data-tool="${id}"]`)
  const duration = tool.getByRole('textbox', { name: text.duration, exact: true })
  const mode = tool.getByRole('combobox', { name: text.mode })
  const durationUnit = tool.getByRole('combobox', { name: text.durationUnit })
  const sizeUnit = tool.getByRole('combobox', { name: text.sizeUnit })
  const size = tool.getByRole('textbox', { name: text.size })
  const calculate = tool.getByRole('button', { name: text.calculate })
  const result = tool.getByTestId('video-result')
  await calculate.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.positive)
  await expect(duration).toBeFocused()
  await duration.press('Tab')
  await expect(durationUnit).toBeFocused()
  await durationUnit.press('Tab')
  await expect(tool.getByRole('textbox', { name: text.audio })).toBeFocused()
  await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
  await calculate.press('Enter')
  await expect(result).toHaveText('309.6 MB')
  await sizeUnit.selectOption('MiB')
  await expect(result).toHaveCount(0)
  await calculate.press('Enter')
  await expect(result).toHaveText('295.25757 MiB')

  await mode.selectOption('targetBitrate')
  await expect(result).toHaveCount(0)
  await sizeUnit.selectOption('MB')
  await size.fill('9.6')
  await size.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.audioBudget)
  await expect(size).toBeFocused()
  await expect(size).toHaveAccessibleDescription(`${text.hint} ${text.errors.audioBudget}`)
  await size.fill('300')
  await size.press('Enter')
  await expect(result).toHaveText('3,872 kb/s')
  await expect(tool.getByTestId('total-bitrate')).toHaveText('4,000 kb/s')
  const resultBox = (await result.boundingBox())!
  const sizeBox = (await size.boundingBox())!
  expect(resultBox.x).toBeGreaterThan(sizeBox.x + sizeBox.width)

  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  const report = await page.evaluate(() => navigator.clipboard.readText())
  expect(report).toBe([
    text.options.targetBitrate, `${text.duration}: 10 ${text.options.minutes}`, `${text.audio}: 128`,
    `${text.size}: 300 MB`, `${text.videoBudget}: 3,872 kb/s`, `${text.totalBitrate}: 4,000 kb/s`, text.approximation,
  ].join('\n'))
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const download = await pending
  expect(download.suggestedFilename()).toBe(`${id}.txt`)
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile search, localized example and error, and FAQ`, async ({ page }, info) => {
    const prefix = locale === 'en' ? '' : `/${locale}`
    const { text, content, shared } = messagesFor(locale)
    const theme = locale === 'ar' || locale === 'hi' ? 'dark' : 'light'
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto(prefix || '/', { waitUntil: 'domcontentloaded' })
    await dismissNoticeboard(page)
    if (locale === 'en' || locale === 'ar') {
      const scripts = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter((resource): resource is PerformanceResourceTiming => resource instanceof PerformanceResourceTiming)
        .filter(resource => new URL(resource.name).pathname.startsWith('/assets/') && resource.name.endsWith('.js'))
        .map(resource => ({ name: new URL(resource.name).pathname, encodedBytes: resource.encodedBodySize })))
      await info.attach(`${locale}-homepage-scripts`, { body: JSON.stringify(scripts), contentType: 'application/json' })
    }
    await page.getByTestId('tool-search').fill(content.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await page.getByRole('button', { name: content.faq[0].question, exact: true }).press('Enter')
    await expect(answer).toBeVisible()

    const tool = page.locator(`[data-tool="${id}"]`)
    const mode = tool.getByRole('combobox', { name: text.mode })
    const duration = tool.getByRole('textbox', { name: text.duration, exact: true })
    const size = tool.getByRole('textbox', { name: text.size })
    const calculate = tool.getByRole('button', { name: text.calculate })
    const result = tool.getByTestId('video-result')
    await mode.selectOption({ label: text.options.targetBitrate })
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    if (locale === 'ar') await duration.fill('١٠٫٠')
    if (locale === 'hi') await duration.fill('१०.०')
    if (locale === 'fr') await duration.fill('10,0')
    await calculate.click()
    const expected = await page.evaluate(locale => new Intl.NumberFormat(locale).format(3872), locale)
    await expect(result).toHaveText(`${expected} kb/s`)
    await expect(duration).toHaveAttribute('dir', 'ltr')
    await expect(result.locator('bdi')).toHaveAttribute('dir', 'ltr')
    const sizeBox = (await size.boundingBox())!
    expect((await result.boundingBox())!.y).toBeGreaterThan(sizeBox.y + sizeBox.height)
    await checkWidth(page)
    if (locale === 'ar' || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }
    if (locale === 'ar') {
      const copy = tool.getByRole('button', { name: shared.copy, exact: true })
      const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
      const copyBox = (await copy.boundingBox())!
      const catBox = (await cat.boundingBox())!
      const noteEdge = await tool.getByText(text.approximation, { exact: true }).evaluate(element => {
        const range = document.createRange()
        range.selectNodeContents(element)
        return range.getBoundingClientRect().right
      })
      expect(copyBox.x + copyBox.width).toBeLessThan(catBox.x)
      expect(noteEdge).toBeLessThan(catBox.x)
      await copy.click()
      await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
    }
    await size.fill('9.6')
    await expect(result).toHaveCount(0)
    await expect(tool.getByRole('button', { name: shared.download, exact: true })).toHaveCount(0)
    await calculate.click()
    await expect(tool.getByRole('alert')).toHaveText(text.errors.audioBudget)
    await expect(size).toBeFocused()
    await expect(size).toHaveAttribute('aria-invalid', 'true')
    await checkWidth(page)
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    await expect(mode).toHaveValue('targetBitrate')
    for (const label of [text.duration, text.audio, text.size]) {
      await expect(tool.getByRole('textbox', { name: label, exact: true })).toHaveValue('')
    }
    await expect(tool.getByRole('alert')).toHaveCount(0)
  })
}
