import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'unicode-inspector', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/unicode-inspector-additions/${locale}.json`, 'utf8'))
let errors: string[], external: string[]
test.beforeEach(async ({ page, baseURL }) => {
  errors = []; external = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === new URL(baseURL!).origin && !url.pathname.startsWith('/api/')) return route.continue()
    if (!['https://analytics.ahrefs.com/analytics.js', 'https://www.googletagmanager.com/gtag/js?id=G-8Q613219YV'].includes(url.href)) external.push(url.href)
    return route.abort()
  })
})
test.afterEach(() => { expect(errors).toEqual([]); expect(external).toEqual([]) })

test('discovery, keyboard, exact encodings, all-row export, errors, pagination and saved tools', async ({ page }, info) => {
  const t = messages('en').unicodeInspector
  await page.goto('/')
  await page.getByTestId('tool-search').fill('unicode inspector')
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(1)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#unicode-input')
  const run = tool.getByRole('button', { name: t.run, exact: true }), output = tool.getByTestId('tool-output')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused()
  await page.keyboard.press('Tab'); await expect(run).toBeFocused(); await page.keyboard.press('Enter')
  await expect(tool.getByTestId('unicode-table').locator('tbody tr')).toHaveCount(12)
  await input.fill('Aé中😀'); await run.click()
  await expect(tool.getByTestId('unicode-summary')).toHaveText('4 code points · 5 UTF-16 units · 10 UTF-8 bytes')
  const row = tool.getByTestId('unicode-table').locator('tbody tr').last()
  await expect(row.locator('td')).toHaveText(['4', '3', '😀', 'U+1F600', '128512', 'F0 9F 98 80', 'D83D DE00', t.kinds.symbol])
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  await expect(tool.getByText(t.encodingHelp, { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  await input.fill('😀'.repeat(2000)); await run.click()
  await expect(tool.getByTestId('unicode-summary')).toHaveText('2000 code points · 4000 UTF-16 units · 8000 UTF-8 bytes')
  await expect(tool.getByTestId('unicode-table').locator('tbody tr')).toHaveCount(50)
  const report = await output.inputValue()
  expect(report.split('\n')).toHaveLength(2001)
  expect(report.split('\n').at(-1)).toBe('2000\t3998\t😀\tU+1F600\t128512\tF0 9F 98 80\tD83D DE00\tSymbol')
  await tool.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(tool.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('unicode-report.tsv')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)
  await tool.getByRole('button', { name: t.next, exact: true }).click()
  const region = tool.getByRole('region', { name: t.table })
  await expect(region).toBeFocused()
  await expect(region.locator('tbody tr').first().locator('td').first()).toHaveText('51')
  await page.keyboard.press('PageDown')
  await expect.poll(() => region.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  await tool.getByRole('button', { name: t.previous, exact: true }).click()
  await expect(region).toBeFocused()
  await expect(region.locator('tbody tr').first().locator('td').first()).toHaveText('1')
  await expect.poll(() => region.evaluate(element => element.scrollTop)).toBe(0)
  // A queued PageDown animation must not resume after the initial reset.
  const positions = await region.evaluate(async element => {
    const samples: number[] = []
    for (let frame = 0; frame < 30; frame++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      samples.push(element.scrollTop)
    }
    return samples
  })
  expect(positions).toEqual(Array(30).fill(0))
  for (const [source, code] of [['', 'required'], ['a'.repeat(2001), 'limit'], ['😀'.repeat(2001), 'limit']]) {
    await input.fill(source); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(output).toHaveCount(0)
  }
  await input.fill(' '); await expect(tool.getByRole('alert')).toHaveCount(0)
  await expect(input).toHaveAttribute('aria-invalid', 'false'); await run.click()
  expect(await output.inputValue()).toContain('\\u{0020}')
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(output).toHaveCount(0)
  await page.goto('/'); await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog'); await dialog.getByRole('textbox').fill('zero width')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
})

test('all 12 languages: mobile discovery, SEO, combining and invisible characters, help and errors', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.unicodeInspector, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(prefix || '/'); await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href', `https://www.toolkitpub.com${language === 'en' ? '' : '/' + language}${path}`)
    for (const [selector, content] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', content)
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#unicode-input')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    await expect(input).toHaveAccessibleName(t.input)
    await expect(input).toHaveAttribute('aria-describedby', 'unicode-hint unicode-error')
    await input.fill('ée\u0301👩\u200D💻\u202E'); await run.click()
    await expect(tool.getByTestId('unicode-summary')).toHaveText(t.summary.replace('{points}', '7').replace('{units}', '9').replace('{bytes}', '19'))
    const rows = tool.getByTestId('unicode-table').locator('tbody tr')
    await expect(rows).toHaveCount(7)
    await expect(rows.nth(2).locator('td').nth(2)).toHaveText('\\u{0301}')
    await expect(rows.nth(4).locator('td').last()).toHaveText(t.kinds.format)
    await expect(rows.last().locator('td').nth(2)).toHaveText('\\u{202E}')
    const report = await tool.getByTestId('tool-output').inputValue()
    expect(report).toContain(t.columns.offset); expect(report).toContain(t.kinds.mark); expect(report).not.toContain('\u202E')
    const summary = tool.locator('summary'); await summary.focus(); await page.keyboard.press('Enter')
    for (const key of ['encodingHelp', 'displayHelp', 'scopeHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    await page.keyboard.press('Enter'); await expect(tool.getByText(t.encodingHelp, { exact: true })).toBeHidden()
    await input.fill(''); await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
    await input.fill('a'.repeat(2001)); await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.limit)
    await expect(input).toBeFocused()
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    expect(await tool.innerText()).not.toMatch(/tools\.unicode-inspector\.|unicodeInspector\.(?:errors|columns|kinds|help)|workbench\./)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  }
})

test('desktop and mobile themes, RTL, bounded long output and horizontal table keyboard scrolling', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).unicodeInspector, theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme
    await page.goto(`${locale === 'en' ? '' : '/' + locale}${path}`)
    const tool = page.locator(`[data-tool="${id}"]`)
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click()
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click()
        await expect(page.locator('html')).toHaveClass(new RegExp(mode))
        await tool.locator('#unicode-input').fill('😀\u202E\u200B\u0301'.repeat(500))
        await tool.getByRole('button', { name: t.run, exact: true }).click()
        await expect(tool.getByTestId('unicode-table').locator('tbody tr')).toHaveCount(50)
        const output = tool.getByTestId('tool-output')
        expect((await output.inputValue()).split('\n')).toHaveLength(2001)
        await output.focus(); await page.keyboard.press('PageDown')
        await expect.poll(() => output.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
        const region = tool.getByRole('region', { name: t.table })
        if (width === 390) {
          expect(await region.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true)
          await region.focus(); await page.keyboard.press(locale === 'ar' ? 'ArrowLeft' : 'ArrowRight')
          await expect.poll(() => region.evaluate(element => Math.abs(element.scrollLeft))).toBeGreaterThan(0)
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}.png`), fullPage: true })
      }
    }
  }
})
