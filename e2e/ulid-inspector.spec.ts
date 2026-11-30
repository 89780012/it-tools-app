import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'ulid-inspector', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const zero = '0'.repeat(26), max = `7${'Z'.repeat(25)}`, sample = '01ARZ3NDEKTSV4RRFFQ69G5FAV'
const errorCases = [
  ['', 'empty', 0], [' '.repeat(10001), 'length', 0], ['\n'.repeat(100), 'lines', 0],
  [`${zero}\n\nINVALID`, 'format', 3], [`8${'0'.repeat(25)}`, 'overflow', 1],
] as const
const toolFor = (page: Page) => page.locator(`[data-tool="${id}"]`)

test('desktop exports, keyboard, errors, favorites and global search', async ({ page }, info) => {
  const t = messages('en').ulid, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = toolFor(page), input = page.locator('#ulid-input'), run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.input)
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(input).toBeFocused(); await run.focus(); await page.keyboard.press('Enter')
  await expect(tool.getByRole('status').first()).toHaveText(t.count.replace('{count}', '2'))
  for (const format of ['report', 'normalized', 'json']) {
    await page.locator('#ulid-format').selectOption(format)
    const output = tool.getByTestId('tool-output'), value = await output.inputValue()
    await expect(output).toHaveAccessibleName(t[format])
    if (format === 'report') expect(value).toContain('UTC time: 1970-01-01T00:00:00.000Z')
    if (format === 'normalized') expect(value).toBe(`${sample}\n${zero}`)
    if (format === 'json') {
      const rows = JSON.parse(value)
      expect(rows).toHaveLength(2)
      expect(rows[1]).toEqual({ line: 2, ulid: zero, timestampMs: '0', utc: '1970-01-01T00:00:00.000Z', randomnessHex: '0'.repeat(20), hex: '0'.repeat(32) })
    }
    await tool.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(tool.getByRole('status').last()).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await tool.getByRole('button', { name: w.download, exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(`ulid-${format}.${format === 'json' ? 'json' : 'txt'}`)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  for (const [value, code, line] of errorCases) {
    await input.fill(value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', String(line)))
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', 'ulid-hint ulid-error')
  }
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
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(sample)
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

for (const locale of locales) test(`${locale}: mobile discovery, localized output, all errors, help and SEO`, async ({ page }, info) => {
  const m = messages(locale), t = m.ulid, w = workbench(locale), meta = m.tools[id], errors: string[] = []
  const { seo, tools } = JSON.parse(readFileSync(`src/i18n/messages/tool-guides-additions/${locale}.json`, 'utf8'))
  const { seo: headings } = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8'))
  const guide = tools[id]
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
  const tool = toolFor(page), input = page.locator('#ulid-input'), run = tool.getByRole('button', { name: t.run, exact: true })
  const main = page.getByRole('main')
  for (const heading of [headings.tool_introduction, seo.tool_usage, headings.frequently_asked_questions]) {
    await expect(main.getByRole('heading', { name: heading, exact: true })).toBeVisible()
  }
  await expect(main.locator('[data-tool-help="introduction"]')).toHaveText(guide.introduction)
  await expect(main.locator('[data-tool-help="step"]')).toHaveText(guide.usage)
  const question = main.getByRole('button', { name: guide.faq[0].question })
  const answer = main.locator('[data-tool-help="answer"]').first()
  await expect(question).toHaveAttribute('aria-expanded', 'false')
  await expect(answer).toBeHidden()
  await question.focus()
  await page.keyboard.press('Enter')
  await expect(question).toHaveAttribute('aria-expanded', 'true')
  await expect(answer).toHaveText(guide.faq[0].answer)
  await expect(answer).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(answer).toBeHidden()
  await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
  await expect(tool.getByTestId('tool-output')).toHaveAccessibleName(t.report)
  for (const key of ['utc', 'timestamp', 'randomness', 'hex']) expect(await tool.getByTestId('tool-output').inputValue()).toContain(t[key])
  await expect(tool.getByRole('status').first()).toHaveText(t.count.replace('{count}', '2'))
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  for (const key of ['formatHelp', 'boundaryHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
  await tool.locator('summary').click()
  for (const [value, code, line] of errorCases) {
    await input.fill(value); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', String(line)))
    await expect(input).toBeFocused(); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  expect(await tool.innerText()).not.toMatch(/ulid\.|tools\.ulid-inspector|undefined/)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  await input.fill(`\t${max.toLowerCase()} \n\n${zero}\n${max}`); await run.click()
  await page.locator('#ulid-format').selectOption('normalized')
  await expect(tool.getByTestId('tool-output')).toHaveValue(`${max}\n${zero}\n${max}`)
  await page.locator('#ulid-format').selectOption('json')
  const rows = JSON.parse(await tool.getByTestId('tool-output').inputValue())
  expect(rows.map((row: { line: number }) => row.line)).toEqual([1, 3, 4])
  expect(rows[0]).toMatchObject({ timestampMs: '281474976710655', utc: '+010889-08-02T05:31:50.655Z', hex: 'F'.repeat(32) })
  expect(errors).toEqual([])
})

test('100 identifiers keep output bounded on mobile/desktop, light/dark and RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).ulid
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    await page.locator('#ulid-input').fill(Array(100).fill(max).join('\n'))
    const tool = toolFor(page)
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByRole('status').first()).toHaveText(t.count.replace('{count}', '100'))
    await page.locator('#ulid-format').selectOption('json')
    const output = tool.getByTestId('tool-output')
    expect(JSON.parse(await output.inputValue())).toHaveLength(100)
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
