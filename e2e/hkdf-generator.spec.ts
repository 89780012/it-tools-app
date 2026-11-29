import { test, expect, type Locator } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { hkdfSync } from 'node:crypto'
import { locales } from '../src/i18n/config'

const id = 'hkdf-generator', path = `/tools/${id}`
const vectorHex = '3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865'
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/hkdf-additions/${locale}.json`, 'utf8'))
// Wait for native smooth scrolling to finish before sending another key.
const settledScroll = (target: Locator) => target.evaluate(element => new Promise<number>((resolve, reject) => {
  let previous = -1, stable = 0, frames = 0
  const sample = () => {
    const current = element.scrollTop
    stable = current === previous ? stable + 1 : 0
    previous = current
    if (stable >= 20) resolve(current)
    else if (++frames > 180) reject(new Error('Textarea scrolling did not settle'))
    else requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
}))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench

test('HKDF vector, exports, errors, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').hkdf, w = workbench('en'), errors: string[] = [], apiRequests: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', request => { if (request.url().includes('/api/')) apiRequests.push(request.url()) })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-crypto').click()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-crypto').click()
  await page.getByTestId('tool-search').fill('HKDF')
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(1)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), ikm = tool.locator('#hkdf-ikm'), run = tool.getByRole('button', { name: t.run, exact: true })
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(ikm).toBeFocused()
  await expect(ikm).toHaveAccessibleName(t.ikm)
  await tool.locator('#hkdf-length').focus()
  await page.keyboard.press('Tab'); await expect(run).toBeFocused(); await page.keyboard.press('Enter')
  await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(vectorHex)
  await expect(tool.getByRole('status').first()).toHaveText(t.complete.replace('{count}', '42'))
  for (const [label, filename] of [[t.hex, 'hkdf-key.hex.txt'], [t.base64, 'hkdf-key.base64.txt'], [t.report, 'hkdf-report.txt']]) {
    const output = tool.getByRole('textbox', { name: label, exact: true }), value = await output.inputValue()
    const controls = output.locator('../..')
    await controls.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(controls.getByRole('status')).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await controls.getByRole('button', { name: w.download, exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  const report = await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()
  expect(report).toContain(`${t.ikmBytes}: 22`)
  expect(report).not.toContain('0b'.repeat(22))
  expect(report).not.toContain('000102030405060708090a0b0c')
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  await expect(tool.getByText(t.saltHelp, { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('en-desktop-results.png'), fullPage: true })
  for (const [field, value, code] of [
    ['ikm', '0x12', 'hex'], ['salt', 'a', 'hex'], ['info', 'zz', 'hex'],
    ['length', '0', 'length'], ['length', '1025', 'length'], ['length', '1e2', 'length'],
    ['ikm', 'aa'.repeat(5001), 'limit'], ['salt', 'a'.repeat(10001), 'limit'],
    ['info', 'ab'.repeat(1025), 'infoLimit'],
  ]) {
    await tool.getByRole('button', { name: w.example, exact: true }).click()
    await tool.locator(`#hkdf-${field}`).fill(value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
    await expect(tool.locator(`#hkdf-${field}`)).toBeFocused()
    await expect(tool.locator(`#hkdf-${field}`)).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.locator(`#hkdf-${field}`)).toHaveAttribute('aria-describedby', 'hkdf-hint hkdf-error')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(ikm).toBeFocused(); await expect(ikm).toHaveValue('')
  await expect(tool.locator('#hkdf-salt')).toHaveValue(''); await expect(tool.locator('#hkdf-info')).toHaveValue('')
  await expect(tool.locator('#hkdf-format')).toHaveValue('text'); await expect(tool.locator('#hkdf-length')).toHaveValue('32')
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await run.click()
  const emptyKey = Buffer.from(hkdfSync('sha256', '', '', '', 32)).toString('hex')
  await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(emptyKey)
  for (const hash of ['SHA-384', 'SHA-512']) {
    await ikm.fill('你好 🌍\n')
    await tool.locator('#hkdf-salt').fill(' 盐 ')
    await tool.locator('#hkdf-info').fill('context / 应用')
    await tool.locator('#hkdf-hash').selectOption(hash)
    await run.click()
    const expected = Buffer.from(hkdfSync(hash.replace('-', '').toLowerCase(), '你好 🌍\n', ' 盐 ', 'context / 应用', 32)).toString('hex')
    await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(expected)
  }
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('你好')
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('HKDF')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(errors).toEqual([]); expect(apiRequests).toEqual([])
})

test('all 12 languages: mobile discovery, SEO, help and localized failures', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.hkdf, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`, w = workbench(locale)
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: t.run, exact: true })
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
    await tool.getByRole('button', { name: w.example, exact: true }).click()
    await run.click()
    await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(vectorHex)
    expect(await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()).toContain(t.scopeHelp)
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    await expect(tool.getByText(t.encodingHelp, { exact: true })).toBeVisible()
    expect(await tool.innerText()).not.toMatch(/hkdf\.|tools\.hkdf-generator|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-results.png`), fullPage: true })
    for (const [field, value, code] of [['length','1025','length'], ['ikm','x','hex'], ['info','aa'.repeat(1025),'infoLimit'], ['salt','a'.repeat(10001),'limit']]) {
      await tool.getByRole('button', { name: w.example, exact: true }).click()
      await tool.locator(`#hkdf-${field}`).fill(value); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(tool.locator(`#hkdf-${field}`)).toBeFocused()
    }
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(tool.locator('#hkdf-ikm')).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('desktop/mobile light/dark RTL with maximum data and output boundaries', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const t = messages(locale).hkdf, tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: t.run, exact: true })
    await tool.locator('#hkdf-ikm').fill('a'.repeat(10000))
    await tool.locator('#hkdf-salt').fill('盐'.repeat(10000))
    await tool.locator('#hkdf-info').fill('é'.repeat(512))
    await tool.locator('#hkdf-length').fill('1024')
    await run.click()
    const expected = Buffer.from(hkdfSync('sha256', 'a'.repeat(10000), '盐'.repeat(10000), 'é'.repeat(512), 1024)).toString('hex')
    const output = tool.getByRole('textbox', { name: t.hex, exact: true })
    await expect(output).toHaveValue(expected)
    await expect(tool.getByRole('status').first()).toHaveText(t.complete.replace('{count}', '1024'))
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    expect(await output.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true)
    await output.focus(); await expect(output).toBeFocused()
    await page.keyboard.press('Control+End')
    expect(await settledScroll(output)).toBeGreaterThan(0)
    expect(await output.evaluate(el => (el as HTMLTextAreaElement).selectionStart)).toBe(expected.length)
    await page.keyboard.press('Control+Home')
    expect(await settledScroll(output)).toBe(0)
    expect(await output.evaluate(el => (el as HTMLTextAreaElement).selectionStart)).toBe(0)
    await page.keyboard.press('PageDown')
    expect(await settledScroll(output)).toBeGreaterThan(0)
    await page.keyboard.press('Control+End')
    expect(await settledScroll(output)).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-max.png`), fullPage: true })
    await tool.locator('#hkdf-info').fill('é'.repeat(513)); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.infoLimit)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
})

test('localized unavailable Web Crypto and native failure states', async ({ page }) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).hkdf
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: t.run, exact: true })
    await page.evaluate(() => { Object.defineProperty(crypto.subtle, 'importKey', { value: () => Promise.reject(new Error('unsupported')), configurable: true }) })
    await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.failed)
    await expect(tool.locator('#hkdf-ikm')).toBeFocused()
    await page.evaluate(() => { Object.defineProperty(crypto, 'subtle', { value: undefined, configurable: true }) })
    await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.unavailable)
    await expect(tool.locator('#hkdf-ikm')).toBeFocused()
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
})
