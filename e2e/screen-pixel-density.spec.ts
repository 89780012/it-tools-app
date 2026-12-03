import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'screen-pixel-density'
const path = `/tools/${id}`

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.screenDensity, content: messages.tools[id], shared }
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

test('desktop keyboard search, error recovery, report export and directory shortcuts', async ({ page }, info) => {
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
  await dialog.getByRole('textbox').fill('pixel pitch')
  await dialog.locator(`a[href="${path}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  expect(routeChunks).toHaveLength(1)

  const tool = page.locator(`[data-tool="${id}"]`)
  const width = tool.getByRole('textbox', { name: text.width })
  const height = tool.getByRole('textbox', { name: text.height })
  const diagonal = tool.getByRole('textbox', { name: text.diagonal })
  const calculate = tool.getByRole('button', { name: text.calculate })
  await calculate.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.resolution.replace('{max}', '100000'))
  await expect(width).toBeFocused()
  await expect(width).toHaveAttribute('aria-invalid', 'true')
  await width.fill('3')
  await width.press('Tab')
  await expect(height).toBeFocused()
  await height.fill('4')
  await height.press('Tab')
  await expect(diagonal).toBeFocused()
  await diagonal.fill('2,5')
  await diagonal.press('Enter')
  await expect(tool.getByRole('status').filter({ hasText: text.ready })).toHaveText(text.ready)
  await expect(tool.getByTestId('screen-density')).toHaveText('2')
  await expect(tool.getByTestId('screen-pitch')).toHaveText('12.7')
  await expect(tool.getByTestId('screen-activeWidth')).toHaveText('3.81')
  await expect(tool.getByTestId('screen-activeHeight')).toHaveText('5.08')
  expect((await tool.getByTestId('screen-density').boundingBox())!.x).toBeGreaterThan((await diagonal.boundingBox())!.x)

  const report = 'Pixel width: 3\nPixel height: 4\nDiagonal (inches): 2.5\nPixel density (PPI): 2\nPixel pitch (mm): 12.7\nVisible width (cm): 3.81\nVisible height (cm): 5.08'
  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const download = await pending
  expect(download.suggestedFilename()).toBe('screen-pixel-density.txt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)

  await tool.getByRole('button', { name: shared.example, exact: true }).click()
  await calculate.press('Enter')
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
  test(`${locale} mobile discovery, results, errors and FAQ`, async ({ page }, info) => {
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
    const diagonal = tool.getByRole('textbox', { name: text.diagonal })
    const calculate = tool.getByRole('button', { name: text.calculate })
    const density = tool.getByTestId('screen-density')
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    if (locale === 'ar') await diagonal.fill('٢٧٫٠')
    if (locale === 'hi') await diagonal.fill('२७.०')
    await calculate.click()
    const expected = await page.evaluate(locale => new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 }).format(108.785539), locale)
    await expect(density).toHaveText(expected)
    await expect(tool.getByText(text.pitch, { exact: true })).toBeVisible()
    await expect(diagonal).toHaveAttribute('dir', 'ltr')
    await expect(density.locator('bdi')).toHaveAttribute('dir', 'ltr')
    const diagonalBox = (await diagonal.boundingBox())!
    expect((await density.boundingBox())!.y).toBeGreaterThan(diagonalBox.y + diagonalBox.height)
    await checkWidth(page)
    if (locale === 'ar' || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }
    if (locale === 'ar') {
      const copy = tool.getByRole('button', { name: shared.copy, exact: true })
      const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
      const copyBox = (await copy.boundingBox())!
      expect(copyBox.x + copyBox.width).toBeLessThan((await cat.boundingBox())!.x)
      await copy.click()
      await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
    }

    await diagonal.fill('0')
    await expect(density).toHaveCount(0)
    await expect(tool.getByRole('button', { name: shared.download, exact: true })).toHaveCount(0)
    await calculate.click()
    const range = await page.evaluate(locale => {
      const format = new Intl.NumberFormat(locale, { useGrouping: false })
      return { min: format.format(0.1), max: format.format(1000) }
    }, locale)
    const error = text.errors.diagonal.replace('{min}', range.min).replace('{max}', range.max)
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(diagonal).toBeFocused()
    await expect(diagonal).toHaveAttribute('aria-invalid', 'true')
    await expect(diagonal).toHaveAccessibleDescription(`${text.hint} ${error}`)
    await checkWidth(page)
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    for (const label of [text.width, text.height, text.diagonal]) {
      await expect(tool.getByRole('textbox', { name: label })).toHaveValue('')
    }
    await expect(tool.getByRole('alert')).toHaveCount(0)
  })
}
