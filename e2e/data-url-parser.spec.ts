import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'data-url-parser', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/data-url-additions/${locale}.json`, 'utf8'))
const invalid = [
  ['', 'required'], ['data:,' + 'x'.repeat(199995), 'limit'], ['https://example.com', 'scheme'],
  ['data:text/plain', 'comma'], ['data:,hello world', 'characters'], ['data:,%GG', 'escape'],
  ['data:;x=a;X=b,ok', 'metadata'], ['data:;base64,YR==', 'base64'],
] as const

test('byte inspection, exports, errors, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').dataUrl, errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-frontend').click()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-frontend').click()
  await expect(page).toHaveURL(/category=frontend/)
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(visibleToolsConfig.find(group => group.id === 'frontend')!.tools.length)
  await page.getByTestId('tool-search').fill('RFC 2397')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#data-url-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
  await expect(input).toBeFocused()
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused()
  await run.focus(); await page.keyboard.press('Enter')
  await expect(tool.getByTestId('data-url-size')).toHaveText('11')
  await expect(tool.getByRole('textbox', { name: t.text, exact: true })).toHaveValue('你好 🌍')
  for (const [label, filename] of [[t.text, 'data-url-utf8.txt'], [t.hex, 'data-url-hex.txt'], [t.base64Output, 'data-url-base64.txt'], [t.report, 'data-url-report.txt']]) {
    const output = tool.getByRole('textbox', { name: label, exact: true }), value = await output.inputValue()
    const controls = output.locator('../..')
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
  await input.fill('data:application/octet-stream,%00%FF%0D%0A%EF%BB%BF')
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await run.click()
  await expect(tool.getByText(t.binary, { exact: true })).toBeVisible()
  await expect(tool.getByRole('textbox', { name: t.text, exact: true })).toHaveCount(0)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: t.downloadBytes, exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('data-url-payload.bin')
  expect([...readFileSync((await download.path())!)]).toEqual([0, 255, 13, 10, 239, 187, 191])
  for (const [source, expected] of [
    ['data:,', ''], ['data:,a+b,c%23%25', 'a+b,c#%'],
    ['data:text/html,%3Cscript%3Ealert(1)%3C/script%3E', '<script>alert(1)</script>'],
    ['data:;base64,SGVsbG8%3D', 'Hello'],
  ]) {
    await input.fill(source); await run.click()
    await expect(tool.getByRole('textbox', { name: t.text, exact: true })).toHaveValue(expected)
    await expect(tool.getByRole('textbox', { name: t.text, exact: true }).locator('../..').getByRole('button', { name: 'Copy', exact: true })).toBeEnabled()
  }
  for (const [value, code] of invalid) {
    await input.fill(value); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await page.goto('/')
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('embedded resource')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(errors).toEqual([])
})

test('12 languages: mobile discovery, metadata, UTF-8, binary and errors', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.dataUrl, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href', `https://www.toolkitpub.com${language === 'en' ? '' : '/' + language}${path}`)
    for (const [selector, content] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', content)
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#data-url-input')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    await expect(input).toHaveAccessibleName(t.input)
    await expect(input).toHaveAttribute('dir', 'ltr')
    await input.fill('data:;charset=utf-8,%D9%85%D8%B1%D8%AD%D8%A8%D8%A7+%E4%BD%A0%E5%A5%BD')
    await run.click()
    await expect(tool.getByRole('textbox', { name: t.text, exact: true })).toHaveValue('مرحبا+你好')
    await expect(tool.getByRole('textbox', { name: t.text, exact: true })).toHaveAttribute('dir', 'auto')
    await expect(tool.getByTestId('data-url-encoding')).toHaveText(t.percent)
    const report = await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()
    expect(report).toContain(`${t.mediaType}: text/plain`)
    expect(report).toContain(`${t.parameters}:\ncharset=utf-8`)
    expect(report).toContain(t.scopeHelp)
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['formatHelp', 'textHelp', 'scopeHelp']) await expect(tool.locator('details').getByText(t[key], { exact: true })).toBeVisible()
    expect(await tool.innerText()).not.toMatch(/dataUrl\.|tools\.data-url-parser|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-results.png`), fullPage: true })
    await input.fill('data:,%FF'); await run.click()
    await expect(tool.getByText(t.binary, { exact: true })).toBeVisible()
    await expect(tool.getByTestId('data-url-charset')).toHaveText('US-ASCII')
    for (const [value, code] of invalid) {
      await input.fill(value); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
      await expect(input).toBeFocused()
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    if (locale === 'zh') await page.screenshot({ path: info.outputPath('zh-mobile-error.png'), fullPage: true })
  }
  expect(errors).toEqual([])
})

test('desktop/mobile, light/dark, RTL and maximum input', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const t = messages(locale).dataUrl, tool = page.locator(`[data-tool="${id}"]`)
    await tool.locator('#data-url-input').fill('data:,' + 'x'.repeat(199994))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('data-url-size')).toHaveText('199994')
    await expect(tool.getByRole('textbox', { name: t.text, exact: true })).toHaveValue('x'.repeat(199994))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}.png`), fullPage: true })
  }
})
