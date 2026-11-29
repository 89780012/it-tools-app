import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
const id = 'cookie-parser', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/cookie-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench

test('Cookie success, failures, exact exports, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').cookieParser, errors: string[] = [], apiRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill('Cookie')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#cookie-input'), run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.input)
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.empty)
  await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused()
  await run.focus(); await page.keyboard.press('Enter')
  const header = tool.getByRole('textbox', { name: t.header, exact: true }), json = tool.getByRole('textbox', { name: t.json, exact: true })
  await expect(header).toHaveValue('Cookie: session=demo123; theme=dark; tag="a=b"; tag=second; empty=')
  expect(JSON.parse(await json.inputValue())).toEqual([
    { name: 'session', value: 'demo123', quoted: false }, { name: 'theme', value: 'dark', quoted: false },
    { name: 'tag', value: 'a=b', quoted: true }, { name: 'tag', value: 'second', quoted: false },
    { name: 'empty', value: '', quoted: false },
  ])
  await expect(tool.getByTestId('cookie-duplicates')).toHaveText(t.duplicateHelp)
  await expect(tool.getByRole('row')).toHaveCount(6)
  for (const [field, filename] of [[header, 'cookie-header.txt'], [json, 'cookies.json']] as const) {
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
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  for (const [value, code, index] of [
    ['a=b\n', 'characters', 0], ['a=b; bad', 'pair', 2], ['a b=c', 'name', 1],
    ['a="space value"', 'value', 1], ['a=x,y=z', 'value', 1], ['a=b;', 'pair', 2],
    [Array(101).fill('a=b').join(';'), 'count', 0], ['x'.repeat(16385), 'limit', 0],
  ] as const) {
    await input.fill(value); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code] + (index ? ' ' + t.atPair.replace('{index}', String(index)) : ''))
    await expect(input).toBeFocused(); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  const maximum = 'a=' + 'x'.repeat(16382)
  await input.fill(maximum); await run.click(); await expect(header).toHaveValue('Cookie: ' + maximum)
  await input.fill('a=%20+; A=""; a=last=='); await run.click()
  expect(JSON.parse(await json.inputValue()).map((p: { value: string }) => p.value)).toEqual(['%20+', '', 'last=='])
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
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
  const storage = await page.evaluate(() => JSON.stringify(localStorage))
  expect(storage).not.toContain('demo123'); expect(storage).not.toContain('last==')
  expect(errors).toEqual([]); expect(apiRequests).toEqual([])
})

test('12 languages: search, mobile result/error/help, labels and SEO', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.cookieParser, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`, w = workbench(locale)
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#cookie-input'), run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(input).toHaveAccessibleName(t.input)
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
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    await expect(tool.getByRole('status').first()).toHaveText(t.complete)
    await expect(tool.getByRole('textbox', { name: t.header, exact: true })).toHaveValue('Cookie: session=demo123; theme=dark; tag="a=b"; tag=second; empty=')
    await expect(tool.getByRole('columnheader', { name: t.quoted, exact: true })).toBeVisible()
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['syntaxHelp', 'scopeHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    await input.fill('a=b,c=d'); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.value + ' ' + t.atPair.replace('{index}', '1'))
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(await tool.innerText()).not.toMatch(/cookieParser\.|tools\.cookie-parser|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('100 pairs: keyboard scrolling, desktop/mobile, RTL, light/dark', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).cookieParser
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.locator('#cookie-input').fill(Array.from({ length: 100 }, (_, i) => `n${i}=${'x'.repeat(150)}`).join('; '))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByRole('row')).toHaveCount(101)
    const region = tool.getByRole('region', { name: t.table }), output = tool.getByRole('textbox', { name: t.json, exact: true })
    expect(await region.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(288)
    await region.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBe(0)
    expect(JSON.parse(await output.inputValue())).toHaveLength(100)
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-max.png`), fullPage: true })
  }
})
