import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'email-header-decoder', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/email-header-additions/${locale}.json`, 'utf8'))
const invalid = [
  ['', 'required'], ['a'.repeat(20001), 'limit'], ['a\nb', 'newline'],
  ['=?utf-8?X?a?=', 'syntax'], ['=?utf-8?Q?' + 'a'.repeat(64) + '?=', 'wordLength'],
  ['=?utf-8?B?AB==?=', 'base64'], ['=?utf-8?Q?=ZZ?=', 'q'],
  ['=?utf-7?Q?a?=', 'charset'], ['=?utf-8?Q?=FF?=', 'decode'],
] as const

test('decoding, errors, exports, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').emailHeader, errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-text').click()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-text').click()
  await expect(page).toHaveURL(/category=text/)
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(visibleToolsConfig.find(group => group.id === 'text')!.tools.length)
  await expect(page.getByTestId('tool-card-binary-encoder-decoder')).toBeVisible()
  await page.getByTestId('tool-search').fill('RFC 2047')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#email-header-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
  await expect(input).toBeFocused()
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused()
  await run.focus()
  await page.keyboard.press('Enter')
  await expect(tool.getByTestId('email-header-count')).toHaveText(t.count.replace('{count}', '3'))
  await expect(tool.getByRole('textbox', { name: t.decoded, exact: true })).toHaveValue('你好 🌍 — café')
  for (const [label, filename] of [[t.decoded, 'decoded-email-header.txt'], [t.report, 'email-header-report.txt']]) {
    const output = tool.getByRole('textbox', { name: label, exact: true }), value = await output.inputValue()
    expect(value).toContain('你好 🌍 — café')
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
  for (const [value, expected] of [
    ['=?Shift_JIS?Q?=93=FA=96=7B?=', '日本'], ['=?ISO-8859-1?Q?=80?=', '€'],
    ['=?UTF-8?Q?=3Cscript=3Ealert(1)=3C/script=3E?=', '<script>alert(1)</script>'],
    ['plain Unicode مرحبا', 'plain Unicode مرحبا'],
  ]) {
    await input.fill(value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('textbox', { name: t.decoded, exact: true })).toHaveValue(expected)
  }
  for (const [value, code] of invalid) {
    await input.fill(value)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{word}', '1'))
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await input.fill('=?utf-8?Q?ok?= =?us-ascii?B?/w==?=')
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.decode.replace('{word}', '2'))
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await page.goto('/')
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('MIME subject')
  await dialog.locator(`a[href="${path}"]`).focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(errors).toEqual([])
})

test('12 languages: mobile search, decoding, errors, help and SEO', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.emailHeader, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#email-header-input')
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    await expect(input).toHaveAccessibleName(t.input)
    await expect(input).toHaveAttribute('dir', 'ltr')
    await input.fill('=?UTF-8?B?5L2g5aW9?=\n =?UTF-8?Q?_=F0=9F=8C=8D?=')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await run.click()
    await expect(tool.getByRole('textbox', { name: t.decoded, exact: true })).toHaveValue('你好 🌍')
    await expect(tool.getByRole('textbox', { name: t.decoded, exact: true })).toHaveAttribute('dir', 'auto')
    const report = await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()
    expect(report).toContain(t.count.replace('{count}', '2'))
    expect(report).toContain(`${t.charset}: UTF-8 → utf-8`)
    expect(report).toContain(t.scopeHelp)
    await tool.locator('summary').focus()
    await page.keyboard.press('Enter')
    for (const key of ['formatHelp', 'charsetHelp', 'scopeHelp']) await expect(tool.locator('details').getByText(t[key], { exact: true })).toBeVisible()
    expect(await tool.innerText()).not.toMatch(/emailHeader\.|tools\.email-header-decoder|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-results.png`), fullPage: true })
    for (const [value, code] of invalid) {
      await input.fill(value)
      await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{word}', '1'))
      await expect(input).toBeFocused()
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    if (locale === 'zh') await page.screenshot({ path: info.outputPath('zh-mobile-error.png'), fullPage: true })
  }
  expect(errors).toEqual([])
})

test('desktop/mobile, light/dark, RTL and bounded large outputs', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const t = messages(locale).emailHeader, tool = page.locator(`[data-tool="${id}"]`)
    const source = Array(100).fill('=?UTF-8?B?2YXYsdit2KjYpw==?=').join('\n ') + 'x'.repeat(15000)
    await tool.locator('#email-header-input').fill(source)
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('email-header-count')).toHaveText(t.count.replace('{count}', '100'))
    await expect(tool.getByRole('textbox', { name: t.decoded, exact: true })).toHaveValue('مرحبا'.repeat(100) + 'x'.repeat(15000))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}.png`), fullPage: true })
  }
})
