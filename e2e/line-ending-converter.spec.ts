import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'line-ending-converter'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/line-ending-converter-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, lineEndingConverter: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    tool, t, w, button, guide: tools[id], convert: button(t.convert),
    text: tool.getByRole('textbox', { name: t.text }),
    file: tool.locator('input[type="file"]'),
    target: tool.getByRole('combobox', { name: t.target }),
    final: tool.getByRole('combobox', { name: t.final }),
    error: tool.getByRole('alert'),
    output: tool.getByRole('group', { name: t.output }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('validates file bytes, counts mixed endings and downloads the exact UTF-8 result', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.tool.getByRole('radio', { name: f.t.modes.file }).check()
  await f.convert.press('Enter')
  const choose = f.button(f.t.choose)
  await expect(choose).toBeFocused()
  await expect(choose).toHaveAttribute('aria-describedby', /line-ending-converter-error/)
  await expect(f.error).toHaveText(f.t.errors.empty)

  await f.file.setInputFiles({ name: 'malformed.txt', mimeType: 'text/plain', buffer: Buffer.from([0xc0, 0xaf]) })
  await f.convert.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.invalidText)
  await expect(f.output).toHaveCount(0)

  await f.file.setInputFiles({ name: 'large.txt', mimeType: 'text/plain', buffer: Buffer.alloc(1024 * 1024 + 1, 'a') })
  await f.convert.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.tooLarge)

  const [picker] = await Promise.all([page.waitForEvent('filechooser'), choose.press('Enter')])
  await picker.setFiles({ name: 'mixed.txt', mimeType: 'text/plain', buffer: Buffer.from('\uFEFF北\r\nB\nC\rD') })
  await f.target.selectOption('CRLF')
  await f.final.selectOption('add')
  await f.convert.press('Enter')
  await expect(f.error).toHaveCount(0)
  await expect(f.tool.locator('dd')).toHaveText(['1', '1', '1'])
  await expect(f.tool.getByText('Output: 4 line endings, 17 bytes in UTF-8.')).toBeVisible()
  await expect(f.tool.getByText(f.t.bom, { exact: false })).toBeVisible()
  await expect(f.tool.locator('pre').getByText('CRLF', { exact: true })).toHaveCount(4)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('converted-line-endings.txt')
  expect(readFileSync(await download.path())).toEqual(Buffer.from('\uFEFF北\r\nB\r\nC\r\nD\r\n'))
})

test('copies a pasted result, permits empty output and resets the form', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.text.fill('one\r\ntwo\r\n\r\n')
  await f.final.selectOption('remove')
  await f.convert.press('Enter')
  await expect(f.tool.locator('dd')).toHaveText(['3', '0', '0'])
  await f.button(f.w.copy).press('Enter')
  await expect(f.output.getByRole('status')).toHaveText(f.w.copied)
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('one\ntwo')

  await f.text.fill('\n\n')
  await expect(f.output).toHaveCount(0)
  await f.convert.press('Enter')
  await expect(f.tool.getByText(f.t.noPreview)).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(readFileSync(await download.path())).toHaveLength(0)

  await f.button(f.w.clear).press('Enter')
  await expect(f.tool.getByRole('radio', { name: f.t.modes.text })).toBeFocused()
  await expect(f.text).toHaveValue('')
  await expect(f.final).toHaveValue('keep')
  await expect(f.target).toHaveValue('LF')
  await expect(f.output).toHaveCount(0)
  await expect(f.tool.getByText(f.t.waiting)).toBeVisible()
})

test('finds the converter through localized search, the category, favorites and recent history', async ({ page }) => {
  const search = page.getByTestId('tool-search')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await expect(search).toBeEditable()
  await search.fill('统一换行')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = visibleToolsConfig.find(group => group.id === 'text')!
  const toggle = sidebar.getByTestId('sidebar-category-text')
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.press('Enter')
  const preview = toggle.locator('..').locator('a[href*="/tools/"]')
  expect(await preview.evaluateAll(links => links.map(link => link.getAttribute('href'))))
    .toEqual(category.tools.slice(0, 8).map(tool => tool.path))
  await sidebar.getByTestId('sidebar-browse-text').click()
  await expect(page.getByTestId('category-text')).toHaveAttribute('aria-pressed', 'true')
  const targetPage = Math.floor(category.tools.findIndex(tool => tool.id === id) / 36)
  for (let current = 0; current < targetPage; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('dos2unix')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

  await page.getByTestId('tool-page-favorite').press('Enter')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
})

test('renders the form, errors, results and help in 12 languages at 320 pixels', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 320, height: 844 })
  for (const locale of locales) {
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.tool.getByRole('heading', { name: f.guide.name, level: 1 })).toBeVisible()
    await expect(f.text).toHaveCSS('direction', 'ltr')
    await f.convert.click()
    await expect(f.error).toHaveText(f.t.errors.empty)
    await expect(f.text).toBeFocused()
    await f.button(f.w.example).click()
    await expect(f.tool.getByRole('radio', { name: f.t.modes.file })).toBeChecked()
    await f.convert.click()
    const numbers = new Intl.NumberFormat(locale)
    await expect(f.tool.locator('dd')).toHaveText(Array(3).fill(numbers.format(1)))
    await expect(f.tool.getByText(f.t.summary.replace('{count}', numbers.format(3)).replace('{bytes}', numbers.format(49)))).toBeVisible()
    await expect(f.tool.locator('pre')).toHaveCSS('direction', 'ltr')
    await expect(f.output).toBeVisible()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.locator('[data-slot="collapsible-content"]').filter({ has: answer })).toHaveCSS('animation-name', 'none')
    await expect(page.getByRole('main')).not.toContainText(/(?:lineEndingConverter|tools\.line-ending-converter|workbench)\.[a-zA-Z]+/)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (['ar', 'de', 'hi', 'zh'].includes(locale)) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-320px.png`), fullPage: true })
    }
  }
  expect(errors).toEqual([])
})

test('fits a phone and desktop in both themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.text.fill('North: 18\nWest: 24\nSouth: 33')
  await f.target.selectOption('CRLF')
  await f.convert.press('Enter')
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.output).toBeVisible()
      const input = (await f.text.boundingBox())!
      const result = (await f.tool.locator('pre').boundingBox())!
      if (width === 390) expect(result.y).toBeGreaterThan(input.y + input.height)
      else expect(result.x).toBeGreaterThan(input.x + input.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true })
    }
  }
})
