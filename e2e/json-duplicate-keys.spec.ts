import { test, expect, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { DUPLICATE_KEYS_EXAMPLE, inspectDuplicateKeys } from '../src/lib/json-duplicate-keys'

const id = 'json-duplicate-keys', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/json-duplicate-keys-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const expected = inspectDuplicateKeys(DUPLICATE_KEYS_EXAMPLE)
// Real clipboard paste avoids Chromium's slow insertText path for large strings.
async function paste(page: Page, input: Locator, value: string) {
  await page.evaluate(text => navigator.clipboard.writeText(text), value)
  await input.focus(); await page.keyboard.press('Control+a'); await page.keyboard.press('Control+v')
  await expect(input).toHaveValue(value)
}
const failures = [
  ['', 'empty'], ['{"a":1,"a":2,}', 'syntax'], [' '.repeat(50001), 'length'],
  ['['.repeat(33) + '0' + ']'.repeat(33), 'depth'],
  ['[' + Array(2000).fill('0').join(',') + ']', 'values'],
  [`{"${'x'.repeat(1024)}":0}`, 'path'],
] as const

test('duplicate keys: discovery, exact results and exports, errors, keyboard and saved tools', async ({ page }, info) => {
  const t = messages('en').jsonDuplicateKeys, errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#duplicate-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.input)
  await run.click(); await expect(tool.getByRole('alert')).toContainText(t.errors.empty)
  await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAttribute('aria-describedby', 'duplicate-hint duplicate-error')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused(); await expect(input).toHaveValue(DUPLICATE_KEYS_EXAMPLE)
  await run.focus(); await page.keyboard.press('Enter')
  await expect(tool.getByRole('status').first()).toHaveText(t.found)
  const report = tool.getByRole('textbox', { name: t.report, exact: true })
  const json = tool.getByRole('textbox', { name: t.json, exact: true })
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  await expect(tool.getByTestId('duplicate-duplicateKeyCount')).toHaveText('2')
  await expect(tool.getByTestId('duplicate-extraOccurrences')).toHaveText('2')
  expect(await report.inputValue()).toContain('Decoded key: "host"\nJSON Pointer: "/database/host"')
  expect(await report.inputValue()).not.toContain('replica')
  for (const [field, filename] of [[report, 'duplicate-keys-report.txt'], [json, 'duplicate-keys.json']] as const) {
    const value = await field.inputValue(), controls = field.locator('../..')
    await controls.getByRole('button', { name: 'Copy', exact: true }).click()
    await expect(controls.getByRole('status')).toHaveText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await controls.getByRole('button', { name: 'Download', exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  for (const [value, code] of failures) {
    await paste(page, input, value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toContainText(t.errors[code])
    await expect(input).toBeFocused(); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  await input.fill('{\n "x":1,\n "x":2,\n}')
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(`${t.errors.syntax} Line 4, column 1`)
  for (const [source, groups, extras] of [
    ['[{"id":1},{"id":2}]', 0, 0], ['90071992547409931234567890', 0, 0],
    [String.raw`{"a":1,"\u0061":2,"a":3}`, 1, 2],
    ['{"":1,"":2,"~/":3,"~/":4}', 2, 2],
    ['{"a":{"x":1,"x":2},"a":{"x":3,"x":4}}', 3, 3],
    ['{"__proto__":1,"__proto__":2,"constructor":1,"constructor":2}', 2, 2],
    ['{"<script>alert(1)</script>":0,"<script>alert(1)</script>":1}', 1, 1],
  ] as const) {
    await input.fill(source); await run.click()
    const parsed = JSON.parse(await json.inputValue())
    expect(parsed.duplicateKeyCount).toBe(groups); expect(parsed.extraOccurrences).toBe(extras)
    await expect(tool.getByRole('status').first()).toHaveText(groups ? t.found : t.clean)
    await expect(tool.locator('script')).toHaveCount(0)
  }
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toBeFocused(); await expect(input).toHaveValue('')
  await expect(tool.getByRole('alert')).toHaveCount(0); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('replica')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

test('12 languages: localized discovery, mobile success/errors/help and complete SEO', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.jsonDuplicateKeys, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`, w = workbench(locale)
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#duplicate-input')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(input).toHaveAccessibleName(t.input)
    await expect(input).toHaveAttribute('dir', 'ltr')
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href', `https://www.toolkitpub.com${language === 'en' ? '' : '/' + language}${path}`)
    for (const [selector, value] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', value)
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    await expect(tool.getByRole('status').first()).toHaveText(t.found)
    expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())).toEqual(expected)
    const report = await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()
    expect(report).toContain(`${t.key}: "host"\n${t.pointer}: "/database/host"`)
    expect(report).toContain(t.position.replace('{line}', '3').replace('{column}', '3'))
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['syntaxHelp', 'positionHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    await input.fill('[{"id":1},{"id":2}]'); await run.click()
    await expect(tool.getByRole('status').first()).toHaveText(t.clean)
    for (const [value, code] of failures) {
      await paste(page, input, value); await run.click()
      await expect(tool.getByRole('alert')).toContainText(t.errors[code])
      await expect(tool.getByRole('alert')).toContainText(t.position.split('{line}')[0])
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    expect(await tool.innerText()).not.toMatch(/jsonDuplicateKeys\.|tools\.json-duplicate-keys|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('bounded large reports: mobile/desktop, LTR/RTL, light/dark and keyboard scrolling', async ({ page }, info) => {
  const source = '{' + Array.from({ length: 600 }, (_, i) => `"key${i}":0,"key${i}":1`).join(',') + '}'
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).jsonDuplicateKeys
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#duplicate-input')
    await paste(page, input, source)
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('duplicate-duplicateKeyCount')).toHaveText('600')
    await expect(tool.getByTestId('duplicate-valueCount')).toHaveText('1201')
    const output = tool.getByRole('textbox', { name: t.json, exact: true })
    expect(JSON.parse(await output.inputValue()).duplicates).toHaveLength(600)
    for (const field of [output, tool.getByRole('textbox', { name: t.report, exact: true })]) {
      expect(await field.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(320)
      await field.focus(); await page.keyboard.press('Control+End')
      await expect.poll(() => field.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      await page.keyboard.press('Control+Home')
      await expect.poll(() => field.evaluate(el => el.scrollTop)).toBe(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-large-report.png`), fullPage: true })
    await paste(page, input, ' '.repeat(49998) + '{}')
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByRole('status').first()).toHaveText(t.clean)
    await paste(page, input, '[' + Array(1999).fill('0').join(',') + ']')
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('duplicate-valueCount')).toHaveText('2000')
  }
})
