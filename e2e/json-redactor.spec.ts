import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'json-redactor'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/json-redactor-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, jsonRedactor: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    t, w, guide: tools[id], tool, button, run: button(t.redact),
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    rules: tool.getByRole('textbox', { name: t.rules, exact: true }),
    output: tool.getByRole('textbox', { name: t.output, exact: true }),
    mask: tool.getByRole('radio', { name: t.mask.replace('{marker}', '[REDACTED]') }),
    remove: tool.getByRole('radio', { name: t.remove, exact: true }),
    error: tool.getByRole('alert'),
    status: tool.getByRole('status').first(),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('masks nested fields, checks counts, copies or downloads and clears', async ({ page }) => {
  const apiRequests: string[] = []
  page.on('request', request => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
  })
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.source).toBeFocused()
  await f.run.press('Enter')
  await expect(f.status).toHaveText('Matching fields in the original document: 3.')
  await expect(f.output).toHaveValue(/"requestId": 9007199254740993/)
  const masked = await f.output.inputValue()
  expect(masked).not.toContain('example.com')
  expect(masked).not.toContain('example-token')
  expect(JSON.parse(masked).contacts).toEqual([{ email: '[REDACTED]', role: 'support' }])
  await f.tool.getByText(f.t.counts, { exact: true }).press('Enter')
  await expect(f.tool.locator('dl dd')).toHaveText(['2', '1'])
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByRole('status').last()).toHaveText(f.w.copied)
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(masked)

  await f.rules.fill('["email","accessToken","password"]')
  await expect(f.output).toHaveCount(0)
  await f.mask.press('ArrowRight')
  await expect(f.remove).toBeChecked()
  await f.run.press('Enter')
  await expect(f.status).toContainText('Names with zero matches: 1.')
  await f.tool.getByText(f.t.counts, { exact: true }).click()
  await expect(f.tool.locator('dl dd')).toHaveText(['2', '1', '0'])
  const removed = await f.output.inputValue()
  expect(removed).not.toContain('"email"')
  expect(removed).not.toContain('"accessToken"')
  expect(JSON.parse(removed).contacts).toEqual([{ role: 'support' }])
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).press('Enter')])
  expect(download.suggestedFilename()).toBe('redacted.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(removed)
  await f.button(f.w.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.rules).toHaveValue('')
  await expect(f.mask).toBeChecked()
  await expect(f.output).toHaveCount(0)
  expect(apiRequests).toEqual([])
})

test('rejects ambiguous input, focuses the invalid field and suppresses output with no matches', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.source.fill('{"email":"one","email":"one"}')
  await f.rules.fill('["email"]')
  await f.run.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.duplicateKey)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAccessibleDescription(/duplicate object key/)
  await expect(f.output).toHaveCount(0)
  await f.source.fill('{"Email":"keep"}')
  await f.rules.fill('[]')
  await f.run.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.invalidRules)
  await expect(f.rules).toBeFocused()
  await expect(f.rules).toHaveAttribute('aria-invalid', 'true')
  await f.rules.fill('["email"]')
  await f.run.press('Enter')
  await expect(f.error).toHaveCount(0)
  await expect(f.status).toHaveText(f.t.noMatches)
  await expect(f.output).toHaveCount(0)
  await expect(f.button(f.w.download)).toHaveCount(0)
})

test('is discoverable through catalog and keyboard search, favorites and recent views', async ({ page }) => {
  await page.goto('/zh')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-browse-json-tools').click()
  await expect(page.getByTestId('category-json-tools')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card).toBeVisible()
  const search = page.getByTestId('tool-search')
  await search.fill('隐藏敏感字段')
  await expect(card.getByRole('link', { name: 'JSON 字段脱敏工具' })).toHaveAttribute('href', '/zh' + route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('隐藏敏感字段')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.getByRole('link', { name: /JSON 字段脱敏工具/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === '/zh' + route)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', '/zh' + route)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', '/zh' + route)
})

test('renders localized controls, results, errors and help in all 12 languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    await page.goto(locale === 'en' ? route : `/${locale}${route}`)
    const f = controls(page, locale)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1 })).toHaveText(f.guide.name)
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await expect(f.rules).toHaveAttribute('dir', 'ltr')
    await f.run.press('Enter')
    await expect(f.error).toHaveText(f.t.errors.emptyJson)
    await f.button(f.w.example).click()
    await f.rules.fill('null')
    await f.run.press('Enter')
    await expect(f.error).toHaveText(f.t.errors.invalidRules)
    await f.button(f.w.example).press('Enter')
    await f.run.press('Enter')
    await expect(f.status).toHaveText(f.t.summary.replace('{total}', new Intl.NumberFormat(locale).format(3)))
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveValue(/REDACTED/)
    if (locale === 'ar') {
      const cat = page.getByTestId('new-arrivals')
      await expect(cat).toHaveAttribute('data-phase', 'resting')
      const catButton = (await cat.locator('button[aria-controls="new-arrivals-board"]').boundingBox())!
      const maskLabel = (await f.mask.locator('..').boundingBox())!
      expect(maskLabel.x + maskLabel.width).toBeLessThanOrEqual(catButton.x)
    }
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = page.getByRole('button', { name: f.guide.faq[0].question, exact: true })
    await expect(faq).toHaveAttribute('aria-expanded', 'false')
    await faq.press('Enter')
    await expect(faq).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(f.guide.faq[0].answer, { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (['zh', 'ar', 'hi'].includes(locale)) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-390.png`), fullPage: true })
    }
  }
  expect(errors).toEqual([])
})

test('fits a 320px phone and a desktop in light and dark themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await f.run.press('Enter')
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.output).toBeVisible()
      const input = (await f.source.boundingBox())!
      const output = (await f.output.boundingBox())!
      if (width === 320) expect(output.y).toBeGreaterThan(input.y + input.height)
      else expect(output.x).toBeGreaterThan(input.x + input.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true })
    }
  }
})
