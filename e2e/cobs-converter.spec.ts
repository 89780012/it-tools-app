import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'cobs-converter', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const payload = '11 22 00 33 00 00 44', packet = '03 11 22 02 33 01 02 44'
const errorCases = [
  ['encode', 'GG', 'hex'], ['encode', ' '.repeat(65001), 'length'],
  ['encode', '00'.repeat(20001), 'bytes', 20000],
  ['decode', '01'.repeat(20080), 'bytes', 20079],
  ['decode', '', 'empty'], ['decode', '01 00', 'zero'],
  ['decode', '03 11', 'truncated'], ['decode', '01'.repeat(20002), 'decodedSize'],
] as const
async function fill(page: Page, mode: string, value: string) {
  await page.locator('#cobs-mode').selectOption(mode)
  await page.locator('#cobs-input').fill(value)
}

test('desktop exports, keyboard, errors, favorites and global discovery', async ({ page }, info) => {
  const t = messages('en').cobs, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = page.locator('#cobs-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.payload)
  await expect(page.locator('#cobs-mode')).toHaveAccessibleName(t.mode)
  for (const mode of ['encode', 'decode']) {
    await page.locator('#cobs-mode').selectOption(mode)
    await tool.getByRole('button', { name: w.example, exact: true }).click()
    await expect(input).toBeFocused(); await run.focus(); await page.keyboard.press('Enter')
    const output = tool.getByTestId('tool-output')
    await expect(output).toHaveValue(mode === 'encode' ? packet : payload)
    await tool.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(tool.getByRole('status').last()).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await output.inputValue())
    const pending = page.waitForEvent('download')
    await tool.getByRole('button', { name: w.download, exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(`cobs-${mode}.txt`)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(await output.inputValue())
  }
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  await fill(page, 'decode', '01'); await run.click()
  await expect(tool.getByTestId('tool-output')).toHaveValue('')
  await tool.getByRole('button', { name: w.copy, exact: true }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('')
  const emptyDownload = page.waitForEvent('download')
  await tool.getByRole('button', { name: w.download, exact: true }).click()
  expect(readFileSync((await (await emptyDownload).path())!, 'utf8')).toBe('')
  for (const [mode, value, code, limit] of errorCases) {
    await fill(page, mode, value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{limit}', String(limit)))
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', 'cobs-hint cobs-error')
  }
  await fill(page, 'decode', '03 11'); await run.click()
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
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
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(payload)
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

for (const locale of locales) test(`${locale}: mobile discovery, both modes, localized errors, help and SEO`, async ({ page }, info) => {
  const m = messages(locale), t = m.cobs, w = workbench(locale), meta = m.tools[id], errors: string[] = []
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
  for (const mode of ['encode', 'decode']) {
    await page.locator('#cobs-mode').selectOption(mode)
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    await expect(tool.getByTestId('tool-output')).toHaveValue(mode === 'encode' ? packet : payload)
    await expect(tool.getByTestId('tool-output')).toHaveAccessibleName(mode === 'encode' ? t.encoded : t.decoded)
    await expect(tool.getByRole('status').first()).toHaveText(t.counts.replace('{input}', mode === 'encode' ? '7' : '8').replace('{output}', mode === 'encode' ? '8' : '7'))
  }
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  for (const key of ['formatHelp', 'boundaryHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
  await tool.locator('summary').click()
  for (const [mode, value, code, limit] of errorCases) {
    await fill(page, mode, value); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{limit}', String(limit)))
    await expect(page.locator('#cobs-input')).toBeFocused()
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await fill(page, 'decode', '03 11'); await run.click()
  expect(await tool.innerText()).not.toMatch(/cobs\.|tools\.cobs-converter|undefined/)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(page.locator('#cobs-input')).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  await fill(page, 'encode', ''); await run.click()
  await expect(tool.getByTestId('tool-output')).toHaveValue('01')
  expect(errors).toEqual([])
})

test('maximum payload round trip and bounded output in mobile/desktop, both themes and RTL', async ({ page }, info) => {
  const input = Array(20000).fill('AB').join(' ')
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).cobs
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    await fill(page, 'encode', input)
    const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: t.run, exact: true })
    await run.click()
    const output = tool.getByTestId('tool-output'), encoded = await output.inputValue()
    expect(encoded.split(' ')).toHaveLength(20079)
    expect(encoded.split(' ')).not.toContain('00')
    await fill(page, 'decode', encoded); await run.click()
    await expect(output).toHaveValue(input)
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
