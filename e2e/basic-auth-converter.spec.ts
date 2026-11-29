import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
const id = 'basic-auth-converter', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/basic-auth-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench

test('encode/decode, strict errors, exports, keyboard, favorites and recent discovery', async ({ page }, info) => {
  const t = messages('en').basicAuth, errors: string[] = [], apiRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill('Basic')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), user = tool.locator('#basic-auth-username'), password = tool.locator('#basic-auth-password'), mode = tool.getByRole('combobox')
  await expect(user).toHaveAccessibleName(t.username); await expect(password).toHaveAccessibleName(t.password)
  await tool.getByRole('button', { name: t.encode, exact: true }).click()
  await expect(tool.getByRole('textbox', { name: t.outputHeader, exact: true })).toHaveValue('Authorization: Basic Og==')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(user).toBeFocused()
  await tool.getByRole('button', { name: t.encode, exact: true }).focus(); await page.keyboard.press('Enter')
  const output = tool.getByRole('textbox', { name: t.outputHeader, exact: true }), report = tool.getByRole('textbox', { name: t.report, exact: true })
  await expect(output).toHaveValue('Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==')
  expect(await report.inputValue()).toContain('Username: "Aladdin"'); expect(await report.inputValue()).toContain('Password: "open sesame"')
  for (const [field, filename] of [[output, 'basic-auth-header.txt'], [report, 'basic-auth-credentials.txt']] as const) {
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
  await page.screenshot({ path: info.outputPath('en-desktop-encode.png'), fullPage: true })
  await user.fill('a:b'); await tool.getByRole('button', { name: t.encode, exact: true }).click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.colon); await expect(user).toBeFocused()
  await expect(user).toHaveAttribute('aria-invalid', 'true'); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await user.fill('你好🌍'); await password.fill('🔑: pass ')
  await tool.getByRole('button', { name: t.encode, exact: true }).click()
  const unicodeHeader = await output.inputValue()
  await mode.selectOption('decode'); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  const header = tool.locator('#basic-auth-header'), run = tool.getByRole('button', { name: t.decode, exact: true })
  await header.fill(unicodeHeader); await run.click()
  expect(await report.inputValue()).toContain('"你好🌍"'); expect(await report.inputValue()).toContain('"🔑: pass "')
  for (const [input, code] of [
    ['Bearer Og==', 'syntax'], ['Basic Og==\n', 'syntax'], ['Basic Oh==', 'base64'], ['Basic /zo=', 'utf8'],
    ['Basic dXNlcg==', 'separator'], ['Basic YToK', 'control'], ['a'.repeat(40001), 'limit'],
  ]) {
    await header.fill(input); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
    await expect(header).toBeFocused(); await expect(header).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await tool.getByRole('button', { name: 'Load example', exact: true }).click(); await run.click()
  await expect(output).toHaveValue('Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==')
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(header).toHaveValue(''); await expect(header).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await mode.selectOption('encode'); await expect(user).toHaveValue(''); await expect(password).toHaveValue('')
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  const storage = await page.evaluate(() => JSON.stringify(localStorage))
  expect(storage).not.toContain('Aladdin'); expect(storage).not.toContain('sesame'); expect(storage).not.toContain(unicodeHeader)
  expect(errors).toEqual([]); expect(apiRequests).toEqual([])
})

test('12 languages: mobile search, both modes, localized help/errors and complete SEO', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.basicAuth, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`, w = workbench(locale)
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), mode = tool.getByRole('combobox')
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
    await tool.getByRole('button', { name: t.encode, exact: true }).click()
    await expect(tool.getByRole('textbox', { name: t.outputHeader, exact: true })).toHaveValue('Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==')
    await expect(tool.getByRole('status').first()).toHaveText(t.complete)
    expect(await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()).toContain(t.password + ': "open sesame"')
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    await expect(tool.getByText(t.encodingHelp, { exact: true })).toBeVisible()
    await expect(tool.getByText(t.scopeHelp, { exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-encode.png`), fullPage: true })
    await tool.locator('#basic-auth-username').fill('a:b')
    await tool.getByRole('button', { name: t.encode, exact: true }).click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.colon)
    await mode.selectOption('decode')
    const header = tool.locator('#basic-auth-header'), run = tool.getByRole('button', { name: t.decode, exact: true })
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    expect(await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()).toContain(t.username + ': "Aladdin"')
    await header.fill('Basic /zo='); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.utf8); await expect(header).toBeFocused()
    expect(await tool.innerText()).not.toMatch(/basicAuth\.|tools\.basic-auth-converter|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(header).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('maximum inputs and result scrolling on desktop/mobile, RTL and both themes', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).basicAuth
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.locator('#basic-auth-username').fill('中'.repeat(4096))
    await tool.locator('#basic-auth-password').fill('😀'.repeat(2048))
    await tool.getByRole('button', { name: t.encode, exact: true }).click()
    const output = tool.getByRole('textbox', { name: t.outputHeader, exact: true })
    const maximumHeader = await output.inputValue()
    expect(maximumHeader).toHaveLength(27329)
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    await tool.getByRole('combobox').selectOption('decode')
    await tool.locator('#basic-auth-header').fill(maximumHeader)
    await tool.getByRole('button', { name: t.decode, exact: true }).click()
    const report = tool.getByRole('textbox', { name: t.report, exact: true })
    expect(await report.inputValue()).toContain('"' + '中'.repeat(4096) + '"')
    expect(await report.inputValue()).toContain('"' + '😀'.repeat(2048) + '"')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-max.png`), fullPage: true })
  }
})
