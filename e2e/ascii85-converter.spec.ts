import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'ascii85-converter', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
async function fill(page: Page, input: string, mode = 'encode', format = 'utf8') {
  await page.locator('#a85-mode').selectOption(mode)
  await page.locator('#a85-format').selectOption(format)
  await page.locator('#a85-input').fill(input)
}
const cases = [
  ['f', 'encode', 'hex', 'hex'], ['<~!!', 'decode', 'utf8', 'framing'],
  ['y', 'decode', 'hex', 'character'], ['!z', 'decode', 'hex', 'group'],
  ['uuuuu', 'decode', 'hex', 'overflow'], ['s8W-!', 'decode', 'utf8', 'utf8'],
  ['x'.repeat(100001), 'encode', 'utf8', 'length'],
] as const

test('desktop conversion, binary, empty results, exports, discovery and keyboard', async ({ page }, info) => {
  const t = messages('en').ascii85, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = page.locator('#a85-input')
  const run = tool.getByRole('button', { name: t.run, exact: true }), output = tool.getByTestId('tool-output')
  await expect(input).toHaveAccessibleName(t.source)
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(input).toBeFocused(); await run.focus(); await page.keyboard.press('Enter')
  await expect(output).toHaveValue('<~87cURD]j7BEbo80~>')
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  for (const [value, mode, format, expected, filename] of [
    ['Hello world!', 'encode', 'utf8', '<~87cURD]j7BEbo80~>', 'encoded.a85'],
    ['<~87cURD]j7BEbo80~>', 'decode', 'utf8', 'Hello world!', 'decoded.txt'],
    ['z!!', 'decode', 'hex', '0000000000', 'decoded.hex'],
    ['s8W-!', 'decode', 'hex', 'ffffffff', 'decoded.hex'],
    ['<~~>', 'decode', 'utf8', '', 'decoded.txt'],
    ['', 'encode', 'hex', '<~~>', 'encoded.a85'],
  ]) {
    await fill(page, value, mode, format); await run.click(); await expect(output).toHaveValue(expected)
    const controls = output.locator('../..')
    await controls.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(controls.getByRole('status')).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected)
    const pending = page.waitForEvent('download')
    await controls.getByRole('button', { name: w.download, exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(expected)
  }
  await fill(page, '00', 'encode', 'hex'); await run.click()
  await page.locator('#a85-mode').selectOption('decode'); await expect(output).toHaveCount(0)
  await fill(page, '', 'encode', 'utf8')
  await input.evaluate(element => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(element, '\ud800')
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.unicode)
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Hello world!')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

for (const locale of locales) test(`${locale}: mobile discovery, both modes, errors, help and SEO`, async ({ page }, info) => {
  const m = messages(locale), t = m.ascii85, w = workbench(locale), meta = m.tools[id], errors: string[] = []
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
  await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
  await expect(tool.getByTestId('tool-output')).toHaveValue('<~87cURD]j7BEbo80~>')
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  for (const key of ['formatHelp', 'inputHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
  await page.locator('#a85-mode').selectOption('decode')
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
  await expect(tool.getByTestId('tool-output')).toHaveValue('Hello world!')
  for (const [value, mode, format, code] of cases) {
    await fill(page, value, mode, format); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
    await expect(page.locator('#a85-input')).toBeFocused()
    await expect(page.locator('#a85-input')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('#a85-input')).toHaveAttribute('aria-describedby', 'a85-hint a85-error')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  // Exercise the localized unpaired-surrogate message through a real input event.
  await fill(page, '', 'encode', 'utf8')
  await page.locator('#a85-input').evaluate(element => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(element, '\ud800')
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.unicode)
  expect(await tool.innerText()).not.toMatch(/ascii85\.|tools\.ascii85-converter|undefined/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(page.locator('#a85-input')).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('maximum byte expansion stays bounded in both themes, mobile/desktop and RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).ascii85
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    await fill(page, 'z'.repeat(100000), 'decode', 'hex')
    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    const output = tool.getByTestId('tool-output')
    await expect(output).toHaveValue('00'.repeat(400000))
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    await expect(output).toHaveAttribute('dir', 'ltr')
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-large.png`), fullPage: true })
  }
})
