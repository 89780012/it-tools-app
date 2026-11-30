import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'bencode-decoder', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const bytes = (text: string) => ({ type: 'bytes', hex: Buffer.from(text).toString('hex'), text })
const expected = { byteLength: 42, valueCount: 7, value: { type: 'dictionary', entries: [{ key: bytes('info'), value: {
  type: 'dictionary', entries: [{ key: bytes('length'), value: { type: 'integer', value: '12345' } }, { key: bytes('name'), value: bytes('hello.txt') }],
} }] } }
const errorCases = [
  ['utf8', '', 'empty', 0], ['utf8', ' '.repeat(120001), 'inputLimit', 0],
  ['utf8', 'a'.repeat(50001), 'byteLimit', 0], ['hex', '0x69', 'hex', 0],
  ['utf8', '\ud800', 'unicode', 0], ['utf8', 'li1e', 'syntax', 4], ['utf8', 'i-0e', 'integer', 0],
  ['utf8', '2:a', 'bytes', 0], ['utf8', 'd1:ai1e1:ai2ee', 'dictionary', 7],
  ['utf8', 'l'.repeat(33) + 'e'.repeat(33), 'depth', 32],
  ['utf8', 'l' + 'i0e'.repeat(2000) + 'e', 'nodes', 5998], ['utf8', '0:!', 'trailing', 2],
] as const
async function fill(page: Page, input: string, mode = 'utf8') {
  await page.locator('#bencode-mode').selectOption(mode)
  if (input === '\ud800') {
    // The browser input protocol replaces lone surrogates. Construct this
    // defensive edge case inside the browser and dispatch the real input event.
    await page.locator('#bencode-input').evaluate(element => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(element, String.fromCharCode(0xd800))
      element.dispatchEvent(new Event('input', { bubbles: true }))
    })
  } else await page.locator('#bencode-input').fill(input)
}

test('desktop decoding, binary bytes, exact exports, errors, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').bencodeDecoder, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = page.locator('#bencode-input')
  const run = tool.getByRole('button', { name: t.run, exact: true }), output = tool.getByTestId('tool-output')
  await expect(input).toHaveAccessibleName(t.input)
  await expect(page.locator('#bencode-mode')).toHaveAccessibleName(t.mode)
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(input).toBeFocused(); await run.focus(); await page.keyboard.press('Enter')
  expect(JSON.parse(await output.inputValue())).toEqual(expected)
  await expect(tool.getByRole('status').first()).toHaveText(t.summary.replace('{bytes}', '42').replace('{count}', '7'))
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  for (const [value, mode] of [['d4:infod6:lengthi12345e4:name9:hello.txtee', 'utf8'], ['323aff00', 'hex'], ['i9007199254740993e', 'utf8']]) {
    await fill(page, value, mode); await run.click()
    const json = await output.inputValue()
    await tool.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(tool.getByRole('status').last()).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json)
    const pending = page.waitForEvent('download')
    await tool.getByRole('button', { name: w.download, exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe('bencode-decoded.json')
    expect(readFileSync((await download.path())!, 'utf8')).toBe(json)
  }
  expect(JSON.parse(await output.inputValue()).value).toEqual({ type: 'integer', value: '9007199254740993' })
  for (const [value, decoded] of [['0:', bytes('')], ['6:你好', bytes('你好')], ['3:\ufeff', bytes('\ufeff')], ['le', { type: 'list', items: [] }], ['de', { type: 'dictionary', entries: [] }]] as const) {
    await fill(page, value); await run.click()
    expect(JSON.parse(await output.inputValue()).value).toEqual(decoded)
  }
  await page.locator('#bencode-mode').selectOption('hex')
  await expect(output).toHaveCount(0)
  await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
  expect(JSON.parse(await output.inputValue())).toEqual(expected)
  for (const [mode, value, code, offset] of errorCases) {
    await fill(page, value, mode); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{offset}', String(offset)))
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', 'bencode-hint bencode-error')
    await expect(output).toHaveCount(0)
  }
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(tool.getByRole('alert')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('hello.txt')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

for (const locale of locales) test(`${locale}: localized mobile discovery, results, help, all errors and SEO`, async ({ page }, info) => {
  const m = messages(locale), t = m.bencodeDecoder, w = workbench(locale), meta = m.tools[id], errors: string[] = []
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
  const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: t.run, exact: true })
  for (const mode of ['utf8', 'hex']) {
    await page.locator('#bencode-mode').selectOption(mode)
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    expect(JSON.parse(await tool.getByTestId('tool-output').inputValue())).toEqual(expected)
  }
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  for (const key of ['inputHelp', 'formatHelp', 'limitsHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
  for (const [mode, value, code, offset] of errorCases) {
    await fill(page, value, mode); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{offset}', String(offset)))
    await expect(page.locator('#bencode-input')).toBeFocused()
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  expect(await tool.innerText()).not.toMatch(/bencodeDecoder\.|tools\.bencode-decoder|undefined/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(page.locator('#bencode-input')).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('maximum binary input, bounded output and keyboard scrolling in both themes, mobile/desktop and RTL', async ({ page }, info) => {
  const hex = Buffer.from('49994:').toString('hex') + '00'.repeat(49994)
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).bencodeDecoder
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    await fill(page, hex, 'hex')
    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    const output = tool.getByTestId('tool-output'), result = JSON.parse(await output.inputValue())
    expect(result).toEqual({ byteLength: 50000, valueCount: 1, value: { type: 'bytes', hex: '00'.repeat(49994), text: '\0'.repeat(49994) } })
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(384)
    await expect(output).toHaveAttribute('dir', 'ltr')
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-large.png`), fullPage: true })
  }
})
