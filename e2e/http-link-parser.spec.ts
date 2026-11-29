import { test, expect, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'http-link-parser', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const expected = {
  links: [
    { target: '/api/items?page=2', parameters: [{ name: 'rel', value: 'next' }, { name: 'title', value: 'Next, page' }] },
    { target: '/assets/app.css', parameters: [{ name: 'rel', value: 'preload' }, { name: 'as', value: 'style' }, { name: 'crossorigin', value: null }] },
  ],
  normalized: '</api/items?page=2>; rel=next; title="Next, page", </assets/app.css>; rel=preload; as=style; crossorigin',
}
async function paste(page: Page, field: Locator, value: string) {
  await page.evaluate(value => navigator.clipboard.writeText(value), value)
  await field.focus(); await page.keyboard.press('Control+a'); await page.keyboard.press('Control+v')
  await expect(field).toHaveValue(value)
}
const errorCases = [
  ['', 'required', 0], ['x'.repeat(16385), 'length', 0], ['<é>', 'ascii', 0], ['<a>\n<b>', 'ascii', 0],
  ['<a>,', 'syntax', 5], ['<a%zz>', 'target', 3], ['<a>;x;x', 'duplicate', 8],
  [Array(101).fill('<a>').join(','), 'links', 0],
  ['<a>' + Array.from({ length: 51 }, (_, i) => `;p${i}`).join(''), 'parameters', 0],
] as const

test('Link parsing, failures, exact exports, keyboard, favorites and recent use', async ({ page }, info) => {
  const t = messages('en').httpLink, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/')) requests.push(r.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#link-header')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.header)
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(input).toBeFocused(); await run.focus(); await page.keyboard.press('Enter')
  const normalized = tool.getByRole('textbox', { name: t.normalized, exact: true })
  const json = tool.getByRole('textbox', { name: t.json, exact: true })
  await expect(normalized).toHaveValue(expected.normalized)
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  await expect(tool.getByRole('row')).toHaveCount(3)
  await expect(tool.getByRole('cell', { name: '/api/items?page=2', exact: true })).toBeVisible()
  for (const [field, filename] of [[normalized, 'link-header.txt'], [json, 'link-header.json']] as const) {
    const value = await field.inputValue(), controls = field.locator('../..')
    await controls.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(controls.getByRole('status')).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await controls.getByRole('button', { name: w.download, exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  for (const [value, code, position] of errorCases) {
    await paste(page, input, value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{position}', String(position)))
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', 'link-hint link-error')
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  for (const value of [
    '<>; rel=""; flag; empty="", <../a,b;c>; rel="next prev", <../a,b;c>',
    '<' + 'a'.repeat(16382) + '>',
    '<a>' + Array.from({ length: 50 }, (_, i) => `;p${i}`).join(''),
  ]) {
    await paste(page, input, value); await run.click()
    await expect(tool.getByRole('alert')).toHaveCount(0)
    const result = JSON.parse(await json.inputValue())
    if (value.startsWith('<>;')) {
      expect(result.links[0]).toEqual({ target: '', parameters: [{ name: 'rel', value: '' }, { name: 'flag', value: null }, { name: 'empty', value: '' }] })
      expect(result.links[1].target).toBe('../a,b;c'); expect(result.links[2].target).toBe('../a,b;c')
      await expect(tool.getByRole('cell', { name: t.emptyValue, exact: true })).toBeVisible()
    } else if (value.length === 16384) expect(result.links[0].target).toBe('a'.repeat(16382))
    else expect(result.links[0].parameters).toHaveLength(50)
  }
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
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
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('/api/items?page=2')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

test('12 languages: localized search, result, help, errors and SEO on mobile', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.httpLink, w = workbench(locale), meta = m.tools[id]
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('heading', { name: meta.name, exact: true })).toBeVisible()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#link-header')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())).toEqual(expected)
    await expect(tool.getByRole('status').first()).toHaveText(t.count.replace('{count}', '2'))
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['syntaxHelp', 'valuesHelp', 'scopeHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    for (const [value, code, position] of errorCases) {
      await paste(page, input, value); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{position}', String(position)))
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    expect(await tool.innerText()).not.toMatch(/httpLink\.|tools\.http-link-parser|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('100 links in desktop/mobile, light/dark and LTR/RTL with bounded keyboard scrolling', async ({ page }, info) => {
  const targets = Array.from({ length: 100 }, (_, i) => `/items/${'a'.repeat(60)}/${i}?q=%2F`)
  const value = targets.map((target, i) => `<${target}>; rel=next; title="Page, ${i}"`).join(', ')
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).httpLink
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(value => localStorage.setItem('theme', value), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#link-header')
    await paste(page, input, value)
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    const json = tool.getByRole('textbox', { name: t.json, exact: true })
    const result = JSON.parse(await json.inputValue())
    expect(result.links.map((link: { target: string }) => link.target)).toEqual(targets)
    expect(result.links[99].parameters).toEqual([{ name: 'rel', value: 'next' }, { name: 'title', value: 'Page, 99' }])
    const region = tool.getByRole('region', { name: t.links, exact: true })
    expect(await region.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(320)
    await region.focus(); await page.keyboard.press('PageDown')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    for (const label of [t.normalized, t.json]) {
      const output = tool.getByRole('textbox', { name: label, exact: true })
      expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
      await output.focus(); await page.keyboard.press('Control+End')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      await page.keyboard.press('Control+Home')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await region.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-100-links.png`), fullPage: true })
  }
})
