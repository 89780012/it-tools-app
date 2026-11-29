import { test, expect, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'gcd-lcm-calculator', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const expected = { numbers: ['48', '-180', '120'], gcd: '12', lcm: '720' }
async function paste(page: Page, field: Locator, value: string) {
  await page.evaluate(value => navigator.clipboard.writeText(value), value)
  await field.focus(); await page.keyboard.press('Control+a'); await page.keyboard.press('Control+v')
  await expect(field).toHaveValue(value)
}
const errorCases = [
  ['', 'count', 0], ['12', 'count', 0], ['1\n\n1.5', 'integer', 3], ['1\n٢', 'integer', 2],
  ['1\n' + '0'.repeat(101), 'digits', 2], ['1\n2' + '\n'.repeat(49), 'lines', 0],
  [' '.repeat(12001), 'length', 0],
] as const

test('exact results, errors, exports, keyboard, favorites and recent discovery', async ({ page }, info) => {
  const t = messages('en').gcdLcm, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/')) requests.push(r.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#gcd-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.input)
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(input).toBeFocused(); await run.focus(); await page.keyboard.press('Enter')
  const gcd = tool.getByRole('textbox', { name: t.gcd, exact: true })
  const lcm = tool.getByRole('textbox', { name: t.lcm, exact: true })
  const report = tool.getByRole('textbox', { name: t.report, exact: true })
  const json = tool.getByRole('textbox', { name: t.json, exact: true })
  await expect(gcd).toHaveValue('12'); await expect(lcm).toHaveValue('720')
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  await expect(report).toHaveValue(`${t.numbers}:\n48\n-180\n120\n\n${t.gcd}: 12\n${t.lcm}: 720`)
  for (const [field, filename] of [[gcd, 'gcd.txt'], [lcm, 'lcm.txt'], [report, 'gcd-lcm-report.txt'], [json, 'gcd-lcm.json']] as const) {
    const value = await field.inputValue(), controls = field.locator('../..')
    await controls.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(controls.getByRole('status')).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await controls.getByRole('button', { name: w.download, exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  for (const [value, code, line] of errorCases) {
    await paste(page, input, value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', String(line)))
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', 'gcd-hint gcd-error')
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  for (const [value, expectedGcd, expectedLcm] of [
    ['0\n-0', '0', '0'], ['0\n-18\n24', '6', '0'], [' +0007 \n-13\n', '1', '91'],
    ['9007199254740993\n18014398509481986', '9007199254740993', '18014398509481986'],
    ['9'.repeat(100) + '\n' + '9'.repeat(100), '9'.repeat(100), '9'.repeat(100)],
    [' '.repeat(11997) + '1\n2', '1', '2'],
  ]) {
    await paste(page, input, value); await run.click()
    await expect(gcd).toHaveValue(expectedGcd); await expect(lcm).toHaveValue(expectedLcm)
  }
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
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
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('9007199254740993')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

test('12 languages: localized discovery, result, help, errors and SEO on mobile', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.gcdLcm, w = workbench(locale), meta = m.tools[id]
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('heading', { name: meta.name, exact: true })).toBeVisible()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#gcd-input')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())).toEqual(expected)
    await expect(tool.getByRole('textbox', { name: t.report, exact: true })).toHaveValue(`${t.numbers}:\n48\n-180\n120\n\n${t.gcd}: 12\n${t.lcm}: 720`)
    await expect(tool.getByRole('status').first()).toHaveText(t.count.replace('{count}', '3'))
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['syntaxHelp', 'mathHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    for (const [value, code, line] of errorCases) {
      await paste(page, input, value); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', String(line)))
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    expect(await tool.innerText()).not.toMatch(/gcdLcm\.|tools\.gcd-lcm-calculator|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('full batch: bounded outputs, keyboard scrolling, desktop/mobile, RTL and both themes', async ({ page }, info) => {
  const numbers = Array.from({ length: 50 }, (_, i) => 10n ** 99n + BigInt(i * 2 + 1))
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).gcdLcm
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#gcd-input')
    await paste(page, input, numbers.join('\n'))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    const result = JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())
    expect(result.numbers).toEqual(numbers.map(String)); expect(result.gcd).toBe('1')
    expect(result.lcm.length).toBeGreaterThan(4000); expect(result.lcm.length).toBeLessThanOrEqual(5000)
    for (const n of numbers) expect(BigInt(result.lcm) % n).toBe(0n)
    for (const label of [t.lcm, t.report, t.json]) {
      const output = tool.getByRole('textbox', { name: label, exact: true })
      expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
      await output.focus(); await page.keyboard.press('Control+End')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      await page.keyboard.press('Control+Home')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await tool.getByRole('textbox', { name: t.lcm, exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-full-batch.png`), fullPage: true })
  }
})
