import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { pbkdf2Sync } from 'node:crypto'
import { locales } from '../src/i18n/config'
const id = 'pbkdf2-generator', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/pbkdf2-additions/${locale}.json`, 'utf8'))
const vector = '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b'
const expected = (password: string, salt: string | Buffer, hash = 'sha256', iterations = 2, length = 32) => pbkdf2Sync(password, salt, iterations, length, hash).toString('hex')
const field = (page: Page, name: string) => page.locator(`#pbkdf2-${name}`)

test('derivation, byte encodings, errors, exports and saved discovery', async ({ page }, info) => {
  const t = messages('en').pbkdf2, errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await page.getByTestId('tool-search').fill('key derivation')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: t.run, exact: true })
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(field(page, 'password')).toBeFocused()
  await run.focus(); await page.keyboard.press('Enter')
  await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(vector)
  for (const [label, filename] of [[t.hex, 'pbkdf2-key.hex.txt'], [t.base64, 'pbkdf2-key.base64.txt'], [t.report, 'pbkdf2-report.txt']]) {
    const output = tool.getByRole('textbox', { name: label, exact: true }), value = await output.inputValue(), controls = output.locator('../..')
    await controls.getByRole('button', { name: 'Copy', exact: true }).click()
    await expect(controls.getByRole('status')).toHaveText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await controls.getByRole('button', { name: 'Download', exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-results.png'), fullPage: true })
  await field(page, 'password').fill('SECRET-not-for-report')
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await run.click()
  expect(await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()).not.toContain('SECRET-not-for-report')
  await field(page, 'password').fill('password'); await field(page, 'iterations').fill('2')
  await field(page, 'saltFormat').selectOption('hex'); await field(page, 'salt').fill('00 ff 80 0d 0a')
  for (const hash of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
    await field(page, 'hash').selectOption(hash); await run.click()
    await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(expected('password', Buffer.from('00ff800d0a', 'hex'), hash.replace('-', '').toLowerCase()))
  }
  await tool.getByRole('button', { name: t.randomSalt, exact: true }).click()
  await expect(field(page, 'saltFormat')).toHaveValue('hex')
  const randomSalt = await field(page, 'salt').inputValue()
  expect(randomSalt).toMatch(/^[0-9a-f]{32}$/)
  await run.click()
  await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(expected('password', Buffer.from(randomSalt, 'hex'), 'sha512'))
  for (const [name, value, code] of [
    ['iterations', '0', 'iterations'], ['iterations', '1000001', 'iterations'],
    ['length', '65', 'length'], ['password', 'x'.repeat(10001), 'passwordLimit'],
    ['salt', 'x'.repeat(10001), 'saltLimit'], ['salt', '0x12', 'hex'], ['salt', 'a', 'hex'],
  ]) {
    await tool.getByRole('button', { name: 'Load example', exact: true }).click()
    if (code === 'hex') await field(page, 'saltFormat').selectOption('hex')
    await field(page, name).fill(value); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
    await expect(field(page, name)).toBeFocused()
    await expect(field(page, name)).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(field(page, 'password')).toHaveValue(''); await expect(field(page, 'salt')).toHaveValue('')
  await expect(field(page, 'password')).toBeFocused(); await expect(tool.getByRole('alert')).toHaveCount(0)
  await field(page, 'iterations').fill('1'); await run.click()
  await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(expected('', '', 'sha256', 1))
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('PBKDF2')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(errors).toEqual([])
})

test('all 12 languages: search, metadata, UTF-8 and localized errors on mobile', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.pbkdf2, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href', `https://www.toolkitpub.com${language === 'en' ? '' : '/' + language}${path}`)
    for (const [selector, value] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', value)
    for (const name of ['password', 'salt', 'saltFormat', 'hash', 'iterations', 'length']) await expect(field(page, name)).toHaveAccessibleName(t[name])
    await field(page, 'password').fill(' 密码🌍 '); await field(page, 'salt').fill('ملح\n盐'); await field(page, 'iterations').fill('2')
    await run.click()
    await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(expected(' 密码🌍 ', 'ملح\n盐'))
    const report = await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()
    expect(report).toContain(t.scopeHelp); expect(report).not.toContain(' 密码🌍 ')
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    await expect(tool.getByText(t.encodingHelp, { exact: true })).toBeVisible()
    expect(await tool.innerText()).not.toMatch(/pbkdf2\.|tools\.pbkdf2-generator|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-results.png`), fullPage: true })
    for (const [name, value, code] of [['iterations', '0', 'iterations'], ['length', '0', 'length'], ['salt', 'g0', 'hex'], ['password', 'x'.repeat(10001), 'passwordLimit'], ['salt', 'x'.repeat(10001), 'saltLimit']]) {
      await field(page, 'password').fill('p'); await field(page, 'saltFormat').selectOption('hex'); await field(page, 'salt').fill('00')
      await field(page, 'iterations').fill('1'); await field(page, 'length').fill('32')
      await field(page, name).fill(value); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(field(page, name)).toBeFocused()
    }
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true })
  }
  expect(errors).toEqual([])
})

test('desktop and mobile, light and dark, RTL, maximum work and secure-context failure', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const t = messages(locale).pbkdf2, tool = page.locator(`[data-tool="${id}"]`)
    await field(page, 'password').fill('a'.repeat(10000)); await field(page, 'salt').fill('盐'.repeat(10000))
    await field(page, 'iterations').fill('1'); await field(page, 'length').fill('64')
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(expected('a'.repeat(10000), '盐'.repeat(10000), 'sha256', 1, 64))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}.png`), fullPage: true })
  }
  await page.goto(path)
  const t = messages('en').pbkdf2, tool = page.locator(`[data-tool="${id}"]`)
  await field(page, 'iterations').fill('1000000'); await field(page, 'length').fill('64'); await field(page, 'hash').selectOption('SHA-1')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await run.click()
  await expect(tool.getByRole('button', { name: t.busy, exact: true })).toBeDisabled()
  await expect(field(page, 'password')).toBeDisabled()
  await expect(tool.getByRole('textbox', { name: t.hex, exact: true })).toHaveValue(expected('', '', 'sha1', 1000000, 64), { timeout: 30000 })
  await page.evaluate(() => Object.defineProperty(window, 'crypto', { value: {}, configurable: true }))
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.unavailable)
  await expect(field(page, 'password')).toBeFocused()
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
})
