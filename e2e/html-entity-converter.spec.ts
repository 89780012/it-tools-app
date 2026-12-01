import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'html-entity-converter', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const toolFor = (page: Page) => page.locator(`[data-tool="${id}"]`)
const encoded = '&lt;p title=&quot;café&quot;&gt;Tom &amp; Jerry 😀&lt;/p&gt;'
const decoded = '<p>Tom & Jerry 😀</p>\n© ≂\u0338'
const errorCases = [
  ['a'.repeat(100001), 'length', 0], ['a\0', 'unicode', 2],
  ['😀&amp;\n&bad;', 'reference', 9], ['&#xD800;', 'numeric', 1],
] as const

test('desktop conversion, exports, safety, keyboard and discovery', async ({ page }, info) => {
  const t = messages('en').htmlEntity, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/')) requests.push(pathname)
  })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = toolFor(page), input = page.locator('#entity-input'), mode = page.locator('#entity-mode')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.input)
  await expect(mode).toHaveAccessibleName(t.mode)
  for (const operation of ['encode', 'decode']) {
    await mode.selectOption(operation)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await tool.getByRole('button', { name: w.example, exact: true }).click()
    await expect(input).toBeFocused(); await run.focus(); await page.keyboard.press('Enter')
    const output = tool.getByTestId('tool-output'), value = operation === 'encode' ? encoded : decoded
    await expect(output).toHaveValue(value)
    await expect(output).toHaveAccessibleName(t[operation === 'encode' ? 'encoded' : 'decoded'])
    await tool.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(tool.getByRole('status').last()).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await tool.getByRole('button', { name: w.download, exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(`html-entities-${operation}.txt`)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  await input.fill('&lt;strong&gt;Plain text&lt;/strong&gt;')
  await run.click()
  await expect(tool.getByTestId('tool-output')).toHaveValue('<strong>Plain text</strong>')
  await expect(tool.locator('strong')).toHaveCount(0)
  for (const [value, code, position] of errorCases) {
    await input.fill(value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{position}', String(position)))
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', 'entity-hint entity-error')
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await run.click()
  await expect(tool.getByTestId('tool-output')).toHaveValue('')
  const emptyDownload = page.waitForEvent('download')
  await tool.getByRole('button', { name: w.download, exact: true }).click()
  expect(readFileSync((await (await emptyDownload).path())!, 'utf8')).toBe('')
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('HTML entities')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Tom & Jerry')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

for (const locale of locales) test(`${locale}: mobile search, both modes, all errors, help and SEO`, async ({ page }, info) => {
  const m = messages(locale), t = m.htmlEntity, w = workbench(locale), meta = m.tools[id], errors: string[] = []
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
  const tool = toolFor(page), input = page.locator('#entity-input'), run = tool.getByRole('button', { name: t.run, exact: true })
  for (const mode of ['encode', 'decode']) {
    await page.locator('#entity-mode').selectOption(mode)
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    const value = mode === 'encode' ? encoded : decoded
    await expect(tool.getByTestId('tool-output')).toHaveValue(value)
    await expect(tool.getByTestId('tool-output')).toHaveAccessibleName(t[mode === 'encode' ? 'encoded' : 'decoded'])
    await expect(tool.getByRole('status').first()).toHaveText(t.count.replace('{input}', String((await input.inputValue()).length)).replace('{output}', String(value.length)))
  }
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  for (const key of ['encodeHelp', 'decodeHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
  await expect(page.locator('[data-tool-help="introduction"]')).toHaveText(meta.introduction)
  await expect(page.locator('[data-tool-help="step"]')).toHaveText(meta.usage)
  const faq = meta.faq[0]
  const question = page.getByRole('button', { name: faq.question, exact: true })
  const answer = page.getByText(faq.answer, { exact: true })
  await expect(question).toHaveAttribute('aria-expanded', 'false')
  await expect(answer).toBeHidden()
  await question.focus(); await page.keyboard.press('Enter')
  await expect(question).toHaveAttribute('aria-expanded', 'true')
  await expect(answer).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
  await tool.locator('summary').click()
  for (const [value, code, position] of errorCases) {
    await input.fill(value); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{position}', String(position)))
    await expect(input).toBeFocused(); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  expect(await tool.innerText()).not.toMatch(/htmlEntity\.|tools\.html-entity-converter|undefined/)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  await input.fill('&amp;lt; &#128; &#x10FFFF;'); await run.click()
  await expect(tool.getByTestId('tool-output')).toHaveValue('&lt; € ' + String.fromCodePoint(0x10ffff))
  expect(errors).toEqual([])
})

test('maximum expansion stays bounded on mobile/desktop in both themes and RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).htmlEntity
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ colorScheme: theme as 'light' | 'dark' })
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    await page.locator('#entity-input').fill('"'.repeat(100000))
    const tool = toolFor(page)
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    const output = tool.getByTestId('tool-output')
    await expect(output).toHaveValue('&quot;'.repeat(100000))
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-large.png`), fullPage: true })
  }
})
