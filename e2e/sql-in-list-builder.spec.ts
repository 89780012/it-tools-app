import { test, expect, type Page, type Locator } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'sql-in-list-builder', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/sql-in-list-additions/${locale}.json`, 'utf8'))
// Chromium's insertText path in fill is slow for thousands of lines, even in
// a plain textarea. Exercise the user's real clipboard paste path for bulk input.
async function paste(page: Page, input: Locator, value: string) {
  await page.evaluate(text => navigator.clipboard.writeText(text), value)
  await input.focus()
  await input.press('ControlOrMeta+A')
  await input.press('ControlOrMeta+V')
  await expect(input).toHaveValue(value)
}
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

test('discovery, keyboard, four dialects, clipboard/download and saved tools', async ({ page }, info) => {
  await page.goto('/')
  await page.getByTestId('tool-search').fill('batch IDs')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#sql-in-values')
  const run = tool.getByRole('button', { name: messages('en').sqlIn.run, exact: true })
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused()
  await page.keyboard.press('Tab'); await expect(tool.locator('#sql-in-trim')).toBeFocused()
  await tool.locator('#sql-in-deduplicate').check()
  await run.focus(); await page.keyboard.press('Enter')
  await expect(tool.getByTestId('sql-in-counts')).toHaveText('3 values · 0 empty values skipped · 1 duplicates removed')
  const output = tool.getByTestId('tool-output'), sql = await output.inputValue()
  expect(sql).toBe("IN (\n  'O''Brien',\n  '用户',\n  E'C:\\\\reports'\n)")
  await tool.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(tool.getByRole('status')).toHaveText('Copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(sql)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('in-list.sql')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(sql)
  await page.screenshot({ path: info.outputPath('en-desktop-success.png'), fullPage: true })
  for (const [dialect, literal] of [
    ['mysql', "CONVERT(X'4f27427269656e' USING utf8mb4)"], ['sqlite', "'O''Brien'"], ['sqlserver', "N'O''Brien'"],
  ]) {
    await tool.locator('#sql-in-dialect').selectOption(dialect)
    await expect(output).toHaveCount(0)
    await input.fill("O'Brien"); await run.click()
    await expect(output).toHaveValue(`IN (\n  ${literal}\n)`)
  }
  await tool.locator('#sql-in-type').selectOption('number')
  await expect(tool.locator('#sql-in-dialect')).toBeDisabled()
  await tool.getByRole('button', { name: 'Load example', exact: true }).click(); await run.click()
  await expect(output).toHaveValue('IN (\n  9007199254740993,\n  42,\n  -1.25e2\n)')
  await input.fill('1\n1); SELECT 1'); await run.click()
  await expect(tool.getByRole('alert')).toHaveText(messages('en').sqlIn.errors.number.replace('{line}', '2'))
  await expect(input).toBeFocused(); await expect(output).toHaveCount(0)
  await input.fill('42'); await expect(tool.getByRole('alert')).toHaveCount(0); await run.click()
  await expect(output).toHaveValue('IN (\n  42\n)')
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused()
  await expect(tool.locator('#sql-in-type')).toHaveValue('text')
  await expect(tool.locator('#sql-in-dialect')).toHaveValue('postgres')
  await expect(tool.locator('#sql-in-deduplicate')).not.toBeChecked()
  await expect(output).toHaveCount(0)
  await page.goto('/'); await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog'); await dialog.getByRole('textbox').fill('SQL IN')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
})

test('12 languages: mobile discovery, complete SEO, localized success, help and errors', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.sqlIn, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
    const w = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
    await page.goto(prefix || '/'); await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const [selector, content] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', content)
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#sql-in-values')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    await expect(input).toHaveAccessibleName(t.values)
    for (const key of ['type', 'dialect']) await expect(tool.locator(`#sql-in-${key}`)).toHaveAccessibleName(t[key])
    for (const key of ['trim', 'skipEmpty', 'deduplicate']) await expect(tool.locator(`#sql-in-${key}`)).toHaveAccessibleName(t[key])
    await expect(input).toHaveAttribute('dir', 'ltr')
    await expect(tool.getByText(t.hint, { exact: true })).toBeVisible()
    const summary = tool.locator('summary'); await expect(summary).toHaveText(t.helpTitle)
    await summary.focus(); await page.keyboard.press('Enter')
    for (const key of ['help', 'dialectHelp', 'scope']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    await page.keyboard.press('Enter'); await expect(tool.locator('details')).not.toHaveAttribute('open')
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    const output = tool.getByTestId('tool-output')
    await expect(output).toHaveAccessibleName(t.output)
    await expect(output).toHaveValue("IN (\n  'O''Brien',\n  '用户',\n  E'C:\\\\reports',\n  'O''Brien'\n)")
    await expect(tool.getByTestId('sql-in-counts')).toHaveText(t.counts.replace('{count}', '4').replace('{skipped}', '0').replace('{duplicates}', '0'))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-success.png`), fullPage: true })
    await page.evaluate(() => scrollTo(0, 0))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-first-screen.png`) })
    for (const [value, type, code, line] of [
      ['', 'text', 'empty', 0], ['x'.repeat(200001), 'text', 'limit', 0],
      ['x' + '\n'.repeat(10000), 'text', 'lines', 0], ['a\n\x01', 'text', 'character', 2],
      ['123\n2+2', 'number', 'number', 2],
    ] as const) {
      await tool.locator('#sql-in-type').selectOption(type)
      if (value.length > 10000) await paste(page, input, value)
      else await input.fill(value)
      await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', String(line)))
      await expect(input).toHaveAttribute('aria-invalid', 'true'); await expect(input).toBeFocused()
      await expect(output).toHaveCount(0)
    }
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
    expect(await tool.innerText()).not.toMatch(/sqlIn\.|tools\.sql-in-list-builder\.|workbench\./)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  }
})

test('mobile/desktop, light/dark and RTL at the 10000-line limit', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).sqlIn
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`)
    const tool = page.locator(`[data-tool="${id}"]`)
    await paste(page, tool.locator('#sql-in-values'), Array(10000).fill("用户🌍 O'Brien").join('\n'))
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click()
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click()
        await expect(page.locator('html')).toHaveClass(new RegExp(mode))
        await tool.getByRole('button', { name: t.run, exact: true }).click()
        const output = tool.getByTestId('tool-output')
        await expect(tool.locator('#sql-in-values')).toHaveCSS('field-sizing', 'fixed')
        await expect(output).toHaveCSS('field-sizing', 'fixed')
        expect((await output.inputValue()).split('\n')).toHaveLength(10002)
        expect(await output.evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(320)
        expect(await tool.locator('#sql-in-values').evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(256)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}-limit.png`), fullPage: true })
      }
    }
    const w = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(tool.locator('#sql-in-values')).toHaveValue('')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
})
