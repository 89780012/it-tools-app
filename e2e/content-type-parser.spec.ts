import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'content-type-parser', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/content-type-additions/${locale}.json`, 'utf8'))

test('Content-Type parsing, failures, keyboard, exports and saved discovery', async ({ page }, info) => {
  const t = messages('en').contentType, errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-api').click()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(visibleToolsConfig.find(group => group.id === 'api')!.tools.length)
  await page.getByTestId('tool-search').fill('MIME charset')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#content-type-header')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAccessibleName(t.header)
  await expect(input).toHaveAttribute('aria-describedby', 'content-type-hint content-type-error')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused()
  await run.focus(); await page.keyboard.press('Enter')
  await expect(tool.getByTestId('content-type-mediaType')).toHaveText('application/problem+json')
  await expect(tool.getByTestId('content-type-suffix')).toHaveText('json')
  await expect(tool.getByRole('status').first()).toHaveText(t.complete.replace('{count}', '2'))
  for (const [label, filename] of [[t.normalized, 'content-type.txt'], [t.report, 'content-type-report.txt']]) {
    const output = tool.getByRole('textbox', { name: label, exact: true }), value = await output.inputValue()
    expect(value).toContain('application/problem+json; charset=UTF-8; profile="https://example.com/a;b"')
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
  await input.fill('multipart/form-data; boundary="abc;def"; note="a\\"b\\\\c"; empty=""')
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await run.click()
  await expect(tool.getByTestId('content-type-suffix')).toHaveText(t.none)
  await expect(tool.getByText('a"b\\c', { exact: true })).toBeVisible()
  await expect(tool.getByText(t.emptyValue, { exact: true })).toBeVisible()
  for (const [value, code] of [
    ['text/plain; CHARSET=x; charset=y', 'duplicate'], ['text/*', 'wildcard'],
    ['text /plain', 'syntax'], ['text/plain; a =x', 'syntax'], ['text/plain; a= x', 'syntax'],
    ['text/plain; a="unfinished', 'syntax'], ['text/plain, application/json', 'syntax'],
    ['text/plain; a="中文"', 'syntax'], ['text/plain\n x=y', 'syntax'],
    ['x'.repeat(8193), 'limit'], ['a/b' + Array.from({ length: 51 }, (_, i) => `;p${i}=v`).join(''), 'limit'],
  ]) {
    await input.fill(value); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
    await expect(input).toBeFocused()
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await input.fill('a/b;; charset="UTF-8";;')
  await run.click()
  await expect(tool.getByRole('textbox', { name: t.normalized, exact: true })).toHaveValue('a/b; charset=UTF-8')
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Content-Type')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(errors).toEqual([])
})

test('all 12 languages: discovery, metadata, localized help and failures on mobile', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.contentType, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
    const w = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#content-type-header')
    const run = tool.getByRole('button', { name: t.run, exact: true })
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
    await expect(input).toHaveAccessibleName(t.header)
    await tool.getByRole('button', { name: w.example, exact: true }).click()
    await run.click()
    await expect(tool.getByTestId('content-type-type')).toHaveText('application')
    expect(await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()).toContain(t.scopeHelp)
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    await expect(tool.getByText(t.valuesHelp, { exact: true })).toBeVisible()
    expect(await tool.innerText()).not.toMatch(/contentType\.|tools\.content-type-parser|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-results.png`), fullPage: true })
    for (const [value, code] of [['', 'required'], ['text/*', 'wildcard'], ['text/plain;a=x;A=y', 'duplicate'], ['text/plain;a="中文"', 'syntax'], ['x'.repeat(8193), 'limit']]) {
      await input.fill(value); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(input).toBeFocused()
    }
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('desktop and mobile, light and dark, RTL and exact input boundaries', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const t = messages(locale).contentType, tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#content-type-header')
    const value = 'application/' + 'x'.repeat(8192 - 'application/'.length)
    await input.fill(value); await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByRole('textbox', { name: t.normalized, exact: true })).toHaveValue(value)
    const subtype = tool.getByTestId('content-type-subtype')
    expect(await subtype.evaluate(element => element.clientHeight)).toBeLessThanOrEqual(112)
    expect(await subtype.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true)
    await subtype.focus(); await page.keyboard.press('End')
    await expect(subtype).toBeFocused()
    await expect.poll(() => subtype.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-max.png`), fullPage: true })
    await input.fill('multipart/form-data' + Array.from({ length: 50 }, (_, i) => `;p${i}="abc;def"`).join(''))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByRole('status').first()).toHaveText(t.complete.replace('{count}', '50'))
    const parameters = tool.locator('dl[aria-label]').filter({ hasText: 'p49' })
    await expect(parameters).toHaveAttribute('tabindex', '0')
    expect(await parameters.evaluate(element => element.clientHeight)).toBeLessThanOrEqual(320)
    await parameters.focus(); await page.keyboard.press('End')
    await expect.poll(() => parameters.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  }
})
