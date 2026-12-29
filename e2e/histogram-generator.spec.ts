import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'
import { histogramExample } from '../src/lib/histogram'

const id = 'histogram-generator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/histogram-generator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, histogram: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const input = (name: string) => tool.getByRole('textbox', { name, exact: true })
  return {
    t, w, tool, guide: tools[id], button, input, source: input(t.source), generate: button(t.generate),
    fixed: tool.getByRole('radio', { name: t.fixed, exact: true }),
    automatic: tool.getByRole('radio', { name: t.auto, exact: true }),
    status: tool.getByRole('status').first(), error: tool.getByRole('alert'),
    table: tool.getByRole('table', { name: t.table, exact: true }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('bins exact decimal edges, reports invalid input, exports all pages and clears the form', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.source.fill('1\nNaN')
  await f.generate.press('Enter')
  await expect(f.error).toHaveText('Value 2 must be a decimal number between −1,000,000,000 and 1,000,000,000, with up to 6 decimal places.')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await f.source.fill('-0.1, 0, 0.099999, 0.1, 0.9, 1, 1.000001')
  await page.keyboard.press('Tab')
  await expect(f.automatic).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(f.fixed).toBeChecked()
  const width = f.input(f.t.width)
  await width.fill('0')
  await f.generate.press('Enter')
  await expect(f.error).toHaveText('Enter a bin width greater than zero and at most 1,000,000,000, with up to 6 decimal places.')
  await expect(width).toBeFocused()
  await expect(width).toHaveAttribute('aria-invalid', 'true')
  await expect(width).toHaveAttribute('aria-describedby', `${id}-error`)
  await width.fill('0.1')
  await f.input(f.t.count).fill('10')
  await page.keyboard.press('Enter')
  await expect(f.status).toHaveText('Values: 7 · Bins: 10')
  await expect(f.tool.locator('dd')).toHaveText(['1', '1'])
  await expect(f.table.locator('tbody tr')).toHaveCount(8)
  await expect(f.table.getByRole('row', { name: '[0, 0.1) 2', exact: true })).toBeVisible()
  await expect(f.table.getByRole('row', { name: '[0.1, 0.2) 1', exact: true })).toBeVisible()
  await expect(f.table.getByRole('row', { name: '[0.2, 0.3) 0', exact: true })).toBeVisible()
  await f.button('Next').press('Enter')
  await expect(f.tool.getByText('Page 2 of 2', { exact: true })).toBeVisible()
  await expect(f.table.getByRole('row', { name: '[0.9, 1] 2', exact: true })).toBeVisible()
  await expect(f.button('Next')).toBeDisabled()

  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const rows = (await page.evaluate(() => navigator.clipboard.readText())).trimEnd().split(/\r?\n/)
  expect(rows).toHaveLength(13)
  expect(rows[0]).toBe('type,lower,upper,lower_inclusive,upper_inclusive,count')
  expect(rows[1]).toBe('below,,0,,false,1')
  expect(rows[2]).toBe('bin,0,0.1,true,false,2')
  expect(rows.at(-2)).toBe('bin,0.9,1,true,true,2')
  expect(rows.at(-1)).toBe('above,1,,false,,1')
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('histogram.csv')
  expect(readFileSync(await download.path(), 'utf8')).toBe(rows.join('\r\n') + '\r\n')
  await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', {
    value: async () => { throw new DOMException('Clipboard unavailable', 'NotAllowedError') },
  }))
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.t.copyError, { exact: true })).toBeVisible()

  await width.fill('0.2')
  await expect(f.table).toHaveCount(0)
  await expect(f.button(f.w.download)).toHaveCount(0)
  await f.button(f.w.clear).press('Enter')
  await expect(f.status).toHaveText(f.t.waiting)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.automatic).toBeChecked()
})

test('discovers the tool via localized search, complete category, keyboard search and saved views', async ({ page }) => {
  const search = page.getByTestId('tool-search')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await expect(search).toBeEditable()
  await search.fill('延迟分布')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const developer = sidebar.getByTestId('sidebar-category-developer')
  await developer.click()
  const preview = developer.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const category = visibleToolsConfig.find(group => group.id === 'developer')!
  const pageForTool = Math.floor(category.tools.findIndex(tool => tool.id === id) / 36) + 1
  for (let current = 1; current < pageForTool; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('latency distribution')
  const match = dialog.locator(`a[href="${route}"]`)
  await expect(match).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.getByRole('main').locator('a[href="/tools/descriptive-statistics"]')).toBeVisible()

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

test('runs localized workflows and opens a FAQ with the keyboard in all 12 languages', async ({ page }, info) => {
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
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await f.generate.click()
    await expect(f.error).toHaveText(f.t.errors.empty)
    await expect(f.source).toBeFocused()
    await f.button(f.w.example).click()
    await expect(f.source).toHaveValue(histogramExample)
    await expect(f.source).toHaveCSS('direction', 'ltr')
    await f.generate.click()
    await expect(f.error).toHaveCount(0)
    const numbers = new Intl.NumberFormat(locale)
    await expect(f.status).toHaveText(f.t.summary.replace('{samples}', numbers.format(16)).replace('{bins}', numbers.format(4)))
    await expect(f.table.getByRole('rowheader', { name: '[36, 44]', exact: true })).toBeVisible()

    await f.fixed.check()
    await expect(f.input(f.t.start)).toHaveValue('0')
    const count = f.input(f.t.count)
    await count.fill('51')
    await f.generate.click()
    await expect(f.error).toHaveText(f.t.errors.count.replace('{bins}', numbers.format(50)))
    await expect(count).toBeFocused()
    await count.fill('12')
    await f.generate.click()
    await expect(f.table.getByRole('rowheader', { name: '[0, 10)', exact: true })).toBeVisible()
    await expect(f.tool.getByRole('group', { name: f.t.export, exact: true })).toBeVisible()

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/(?:histogram|tools\.histogram-generator|workbench|catalogNavigation)\.[a-zA-Z]\w*/)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)

    if (['ar', 'hi', 'zh'].includes(locale)) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-320px.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('renders the chart in phone and desktop light and dark layouts', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.source).toBeFocused()
  await f.generate.press('Enter')
  const bars = f.tool.locator('figure [style]')
  await expect(bars).toHaveCount(4)
  await expect(bars.nth(1)).toHaveAttribute('style', 'height: 100%;')
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.status).toHaveText('Values: 16 · Bins: 4')
      const input = (await f.source.boundingBox())!
      const result = (await f.status.boundingBox())!
      if (width === 390) expect(result.y).toBeGreaterThan(input.y + input.height)
      else expect(result.x).toBeGreaterThan(input.x + input.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
