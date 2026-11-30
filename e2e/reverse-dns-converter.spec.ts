import { test, expect, type Page, type Locator } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'reverse-dns-converter', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const reverse6 = '1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa.'
const expected = [
  { address: '192.0.2.1', reverse: '1.2.0.192.in-addr.arpa.', version: 4 },
  { address: '2001:db8::1', reverse: reverse6, version: 6 },
  { address: '8.8.8.8', reverse: '8.8.8.8.in-addr.arpa.', version: 4 },
]
const errorCases = [
  ['', 'required', 0], ['192.0.2.1\n\n256.0.0.1', 'entry', 3], ['fe80::1%eth0', 'entry', 1],
  ['2.0.192.in-addr.arpa.', 'entry', 1], ['0.'.repeat(31) + 'ip6.arpa.', 'entry', 1],
  ['x'.repeat(201), 'entry', 1], ['::1' + '\n'.repeat(100), 'lines', 0], [' '.repeat(20001), 'length', 0],
] as const
async function paste(page: Page, field: Locator, value: string) {
  await page.evaluate(value => navigator.clipboard.writeText(value), value)
  await field.focus(); await page.keyboard.press('Control+a'); await page.keyboard.press('Control+v')
  await expect(field).toHaveValue(value)
}

test('desktop conversion, errors, exact exports, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').reverseDns, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#reverse-dns-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.input)
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(input).toBeFocused(); await run.focus(); await page.keyboard.press('Enter')
  const addresses = tool.getByRole('textbox', { name: t.addresses, exact: true })
  const names = tool.getByRole('textbox', { name: t.names, exact: true })
  const json = tool.getByRole('textbox', { name: t.json, exact: true })
  await expect(addresses).toHaveValue(expected.map(entry => entry.address).join('\n'))
  await expect(names).toHaveValue(expected.map(entry => entry.reverse).join('\n'))
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  for (const [field, filename] of [[addresses, 'ip-addresses.txt'], [names, 'reverse-dns.txt'], [json, 'reverse-dns.json']] as const) {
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
  await paste(page, input, expected.map(entry => entry.reverse.toUpperCase()).join('\n')); await run.click()
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  await paste(page, input, '::ffff:192.0.2.128\n0.0.0.0\n::\n255.255.255.255'); await run.click()
  await expect(addresses).toHaveValue('::ffff:c000:280\n0.0.0.0\n::\n255.255.255.255')
  for (const [value, code, line] of errorCases) {
    await paste(page, input, value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', String(line)))
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', 'reverse-dns-hint reverse-dns-error')
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('192.0.2.128')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

for (const locale of locales) test(`${locale}: mobile localized search, result, help, errors and SEO`, async ({ page }, info) => {
  const m = messages(locale), t = m.reverseDns, w = workbench(locale), meta = m.tools[id], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const prefix = locale === 'en' ? '' : `/${locale}`
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(prefix || '/')
  await page.getByTestId('tool-search').fill(meta.name)
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('html')).toHaveAttribute('lang', locale)
  await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
  await expect(page.getByRole('heading', { name: meta.name, exact: true })).toBeVisible()
  await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
  await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#reverse-dns-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
  expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())).toEqual(expected)
  await expect(tool.getByRole('status').first()).toHaveText(t.count.replace('{count}', '3'))
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  for (const key of ['syntaxHelp', 'normalizationHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
  for (const [value, code, line] of errorCases) {
    await paste(page, input, value); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', String(line)))
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  expect(await tool.innerText()).not.toMatch(/reverseDns\.|tools\.reverse-dns-converter|undefined/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('100 entries, bounded outputs and keyboard scrolling in both themes, mobile/desktop and RTL', async ({ page }, info) => {
  const batch = Array.from({ length: 100 }, (_, index) => `2001:db8::${index.toString(16)}`)
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).reverseDns
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#reverse-dns-input')
    await paste(page, input, batch.join('\n'))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    const result = JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())
    expect(result).toHaveLength(100)
    expect(result[0].address).toBe('2001:db8::'); expect(result[99].address).toBe('2001:db8::63')
    for (const label of [t.addresses, t.names, t.json]) {
      const output = tool.getByRole('textbox', { name: label, exact: true })
      expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
      await output.focus(); await page.keyboard.press('Control+End')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      await page.keyboard.press('Control+Home')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-batch.png`), fullPage: true })
  }
})
