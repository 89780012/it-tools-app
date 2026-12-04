import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'weighted-average-calculator'
const path = `/tools/${id}`

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.weightedAverage, content: messages.tools[id], shared }
}

async function openHome(page: Page, prefix = '') {
  await page.goto(prefix || '/', { waitUntil: 'domcontentloaded' })
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

async function checkWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

test('desktop global search, keyboard validation, exporting, favorites and recent tools', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
  const errors: string[] = []
  const apiRequests: string[] = []
  const routeChunks: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) routeChunks.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openHome(page)
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(routeChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('credit frequency weights')
  await dialog.locator(`a[href="${path}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await expect(sidebar.getByTestId('sidebar-browse-developer')).toBeVisible()
  expect(routeChunks).toHaveLength(1)

  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByRole('textbox', { name: text.pairs })
  const calculate = tool.getByRole('button', { name: text.calculate, exact: true })
  const result = tool.getByTestId('weighted-average')
  await calculate.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.empty)
  await expect(input).toBeFocused()
  await input.press('Tab')
  await expect(calculate).toBeFocused()
  await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
  await calculate.press('Enter')
  await expect(result).toHaveText('93')
  await expect(tool.getByTestId('weighted-totalWeight')).toHaveText('10')
  await expect(tool.getByTestId('weighted-count')).toHaveText('3')
  expect((await result.boundingBox())!.x).toBeGreaterThan((await input.boundingBox())!.x + (await input.boundingBox())!.width)

  await input.fill('5\t0\n\n6;0')
  await expect(result).toHaveCount(0)
  await expect(tool.getByRole('button', { name: shared.copy, exact: true })).toHaveCount(0)
  await calculate.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.zeroWeight)
  await expect(input).toHaveAccessibleDescription(`${text.hint} ${text.errors.zeroWeight}`)
  await input.fill('0;1\n1\t2')
  await calculate.press('Enter')
  await expect(result).toHaveText('0.666667')
  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  const report = [
    `${text.average}: 0.666667`, `${text.totalWeight}: 3`, `${text.count}: 2`, text.precision,
  ].join('\n')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const download = await pending
  expect(download.suggestedFilename()).toBe(`${id}.txt`)
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    const color = theme.toLowerCase()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${color}\\b`))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${color}.png`), fullPage: true, animations: 'disabled' })
  }
  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(errors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile catalog search, calculation, line error and FAQ`, async ({ page }, info) => {
    const prefix = locale === 'en' ? '' : `/${locale}`
    const { text, content, shared } = messagesFor(locale)
    const theme = locale === 'ar' || locale === 'hi' ? 'dark' : 'light'
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await openHome(page, prefix)
    if (locale === 'en' || locale === 'ar') {
      const scripts = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter((resource): resource is PerformanceResourceTiming => resource instanceof PerformanceResourceTiming)
        .filter(resource => new URL(resource.name).pathname.startsWith('/assets/') && resource.name.endsWith('.js'))
        .map(resource => ({ name: new URL(resource.name).pathname, encodedBytes: resource.encodedBodySize })))
      await info.attach(`${locale}-home-scripts`, { body: JSON.stringify(scripts), contentType: 'application/json' })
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
    const input = tool.getByRole('textbox', { name: text.pairs })
    const calculate = tool.getByRole('button', { name: text.calculate, exact: true })
    const result = tool.getByTestId('weighted-average')
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await expect(input).toHaveValue('80 2\n90 3\n100 5')
    if (locale === 'ar') await input.fill('١٫٥ ؛ ١\n٢ ١')
    if (locale === 'hi') await input.fill('१.५;१\n२ १')
    if (locale === 'fr') await input.fill('1,5;1\n2 1')
    await calculate.click()
    const expected = ['ar', 'hi', 'fr'].includes(locale) ? 1.75 : 93
    const formatted = await page.evaluate(({ value, locale }) => new Intl.NumberFormat(locale).format(value), { value: expected, locale })
    await expect(result).toHaveText(formatted)
    await expect(input).toHaveAttribute('dir', 'ltr')
    await expect(input).toHaveCSS('unicode-bidi', 'bidi-override')
    await expect(result.locator('bdi')).toHaveAttribute('dir', 'ltr')
    const inputBox = (await input.boundingBox())!
    expect((await result.boundingBox())!.y).toBeGreaterThan(inputBox.y + inputBox.height)
    await checkWidth(page)
    if (locale === 'ar' || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }
    if (locale === 'ar') {
      await input.screenshot({ path: info.outputPath('ar-mobile-numeric-order.png') })
      const copy = tool.getByRole('button', { name: shared.copy, exact: true })
      const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
      const copyBox = (await copy.boundingBox())!
      expect(copyBox.x + copyBox.width).toBeLessThan((await cat.boundingBox())!.x)
      await copy.click()
      await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
    }

    await input.fill('1 1\n\n2 -1')
    await expect(result).toHaveCount(0)
    await calculate.click()
    const line = await page.evaluate(locale => new Intl.NumberFormat(locale).format(3), locale)
    await expect(tool.getByRole('alert')).toHaveText(text.errors.weight.replace('{line}', line))
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await checkWidth(page)
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    await expect(input).toHaveValue('')
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(input).not.toHaveAttribute('aria-invalid', 'true')
  })
}
