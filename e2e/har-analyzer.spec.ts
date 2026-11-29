import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'har-analyzer', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const entry = () => ({ request: { method: 'GET', url: 'https://example.com/' }, response: { status: 200, bodySize: 10 }, time: 25 })
const wrap = (entries: unknown[]) => JSON.stringify({ log: { entries } })
const expected = {
  summary: { requests: 3, hosts: 2, httpErrors: 1, noResponse: 1, knownBodyBytes: '2176', unknownBodySizes: 1, slowestMs: 850 },
  requests: [
    { index: 1, method: 'GET', url: 'https://example.com/', hostname: 'example.com', status: 200, timeMs: 125.5, bodyBytes: 2048 },
    { index: 2, method: 'POST', url: 'https://api.example.com/items?limit=20', hostname: 'api.example.com', status: 503, timeMs: 850, bodyBytes: 128 },
    { index: 3, method: 'GET', url: 'https://example.com/image.png', hostname: 'example.com', status: 0, timeMs: 40, bodyBytes: null },
  ],
}
const invalidCases: [string, string, number][] = [
  ['', 'json', 0], ['{"log":{}}', 'structure', 0], [wrap(Array(1001).fill({})), 'count', 0],
  [wrap([entry(), null]), 'entry', 2],
  [wrap([{ ...entry(), request: { method: 'GET', url: '/relative' } }]), 'url', 1],
  [wrap([{ ...entry(), request: { method: 'GET /', url: 'https://example.com/' } }]), 'method', 1],
  [wrap([{ ...entry(), request: { method: 'GET\n', url: 'https://example.com/' } }]), 'method', 1],
  [wrap([{ ...entry(), response: { status: 600, bodySize: 0 } }]), 'status', 1],
  [wrap([{ ...entry(), time: -1 }]), 'time', 1],
  [wrap([{ ...entry(), response: { status: 200, bodySize: -2 } }]), 'size', 1],
]

test('HAR workflow, exact exports, file import, keyboard, favorites and global discovery', async ({ page }, info) => {
  const t = messages('en').har, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (r.url().includes('/api/') || new URL(r.url()).hostname.endsWith('example.com')) requests.push(r.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.getByRole('textbox', { name: t.input, exact: true })
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(input).toBeFocused()
  await run.focus(); await page.keyboard.press('Enter')
  const json = tool.getByRole('textbox', { name: t.json, exact: true }), report = tool.getByRole('textbox', { name: t.report, exact: true })
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  await expect(report).toHaveValue('Requests: 3\nUnique hostnames: 2\nHTTP errors (400–599): 1\nNo response (0): 1\nKnown body bytes: 2176\nUnknown body sizes: 1\nSlowest request (ms): 850\n\n#1 GET https://example.com/\nStatus: 200 · Duration (ms): 125.5 · Body (bytes): 2048\n#2 POST https://api.example.com/items?limit=20\nStatus: 503 · Duration (ms): 850 · Body (bytes): 128\n#3 GET https://example.com/image.png\nStatus: 0 · Duration (ms): 40 · Body (bytes): Unknown')
  await expect(tool.getByTestId('har-row').first()).toContainText('https://api.example.com/items?limit=20')
  await tool.getByLabel(t.filter, { exact: true }).selectOption('errors')
  await expect(tool.getByTestId('har-row')).toHaveCount(1)
  for (const [output, filename] of [[report, 'har-report.txt'], [json, 'har-analysis.json']] as const) {
    const value = await output.inputValue(), controls = output.locator('../..')
    await controls.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(controls.getByRole('status')).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await controls.getByRole('button', { name: w.download, exact: true }).click()
    const file = await pending
    expect(file.suggestedFilename()).toBe(filename)
    expect(readFileSync((await file.path())!, 'utf8')).toBe(value)
  }
  expect(JSON.parse(await json.inputValue())).toEqual(expected) // A filtered table must not truncate exports.
  await tool.getByLabel(t.filter, { exact: true }).selectOption('unanswered')
  await expect(tool.getByTestId('har-row')).toHaveCount(1)
  await expect(tool.getByTestId('har-row')).toContainText('image.png')
  await tool.getByLabel(t.filter, { exact: true }).selectOption('all')
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  await expect(tool.getByText(t.formatHelp, { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('en-desktop-results.png'), fullPage: true })
  const fileInput = tool.getByLabel(t.file, { exact: true })
  const imported = wrap([{ ...entry(), request: { method: 'get', url: 'https://example.com/你好?q=private-token' }, response: { status: 201, bodySize: 0 } }])
  const importButton = tool.getByRole('button', { name: t.file, exact: true })
  await expect(importButton).toHaveCount(1)
  await importButton.focus()
  const choosingFile = page.waitForEvent('filechooser')
  await page.keyboard.press('Enter')
  await (await choosingFile).setFiles({ name: 'network.har', mimeType: 'application/json', buffer: Buffer.from('\uFEFF' + imported) })
  await expect(input).toHaveValue('\uFEFF' + imported); await expect(input).toBeFocused()
  await expect(tool.getByText(t.loaded, { exact: true })).toBeVisible()
  await expect(tool.getByTestId('har-result')).toHaveCount(0)
  await run.click()
  expect(JSON.parse(await json.inputValue())).toMatchObject({ summary: { requests: 1, knownBodyBytes: '0' }, requests: [{ url: 'https://example.com/你好?q=private-token', method: 'get' }] })
  await fileInput.setInputFiles({ name: 'double-bom.har', mimeType: 'application/json', buffer: Buffer.from('\uFEFF\uFEFF' + imported) })
  await expect(input).toHaveValue('\uFEFF\uFEFF' + imported); await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.json)
  await input.fill(wrap(Array.from({ length: 26 }, entry))); await run.click()
  await expect(tool.getByTestId('har-row')).toHaveCount(25)
  await expect(tool.getByTestId('har-row').first().locator('td').first()).toHaveText('1')
  await tool.getByRole('button', { name: t.next, exact: true }).click()
  await expect(tool.getByTestId('har-row')).toHaveCount(1)
  await expect(tool.getByTestId('har-row').first().locator('td').first()).toHaveText('26')
  await expect(tool.getByRole('button', { name: t.next, exact: true })).toBeDisabled()
  await tool.getByRole('button', { name: t.previous, exact: true }).click()
  await expect(tool.getByRole('button', { name: t.previous, exact: true })).toBeDisabled()
  await input.fill(' '.repeat(2_000_001)); await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.length)
  await expect(input).toHaveAttribute('aria-invalid', 'true'); await expect(input).toBeFocused()
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0); await expect(tool.getByTestId('har-result')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('private-token')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

for (const locale of locales) test(`${locale}: mobile discovery, localized results, help, all field and file errors`, async ({ page }, info) => {
  const m = messages(locale), t = m.har, w = workbench(locale), meta = m.tools[id], errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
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
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.getByRole('textbox', { name: t.input, exact: true })
  const run = tool.getByRole('button', { name: t.run, exact: true }), file = tool.getByLabel(t.file, { exact: true })
  await expect(tool.locator('h2 svg[aria-hidden="true"]')).toBeVisible()
  await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
  expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())).toEqual(expected)
  await expect(tool.getByText(t.summary.replace('{count}', '3'), { exact: true })).toBeVisible()
  for (const [key, value] of Object.entries(expected.summary)) await expect(tool.getByTestId(`har-${key}`)).toHaveText(String(value))
  await tool.locator('summary').click()
  for (const key of ['formatHelp', 'sizeHelp', 'timeHelp', 'exportHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
  await expect(tool.getByLabel(t.filter, { exact: true }).locator('option')).toHaveText([t.all, t.filterErrors, t.unanswered])
  expect(await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()).toContain(`${t.body}: ${t.unknown}`)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
  for (const [value, code, index] of invalidCases) {
    await input.fill(value); await expect(tool.getByTestId('har-result')).toHaveCount(0); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{index}', String(index)))
    await expect(input).toHaveAttribute('aria-invalid', 'true'); await expect(input).toHaveAttribute('aria-describedby', 'har-limits har-privacy har-error')
    await expect(input).toBeFocused()
  }
  await file.setInputFiles({ name: 'broken.har', mimeType: 'application/json', buffer: Buffer.from([0xc3, 0x28]) })
  await expect(tool.getByRole('alert')).toHaveText(t.errors.file); await expect(tool.getByRole('button', { name: t.file, exact: true })).toBeFocused()
  await file.setInputFiles({ name: 'large.har', mimeType: 'application/json', buffer: Buffer.alloc(2_000_001) })
  await expect(tool.getByRole('alert')).toHaveText(t.errors.fileSize); await expect(tool.getByRole('button', { name: t.file, exact: true })).toBeFocused()
  await expect(file).toHaveAttribute('aria-invalid', 'true'); await expect(file).toHaveAttribute('aria-describedby', 'har-limits har-error')
  // Match the namespace, not the ending of a localized word such as Portuguese “partilhar.”.
  expect(await tool.innerText()).not.toMatch(/\bhar\.|tools\.har-analyzer|undefined|\[object Object\]/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
  await file.setInputFiles({ name: 'empty.har', mimeType: 'application/json', buffer: Buffer.from(wrap([])) })
  await expect(input).toHaveValue(wrap([])); await run.click()
  await expect(tool.getByTestId('har-slowestMs')).toHaveText(t.unknown)
  await expect(tool.getByText(t.noRows, { exact: true })).toBeVisible()
  await expect(tool.getByRole('button', { name: t.next, exact: true })).toBeDisabled()
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('1000 requests: bounded table, pagination, exports, mobile/desktop, RTL and themes', async ({ page }, info) => {
  const rows = Array.from({ length: 1000 }, (_, i) => ({ request: { method: 'GET', url: `https://example.com/${i}/` + 'segment-'.repeat(30) }, response: { status: i % 2 ? 503 : 200, bodySize: 9007199254740991 }, time: i }))
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).har
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.getByRole('textbox', { name: t.input, exact: true }).fill(wrap(rows))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('har-knownBodyBytes')).toHaveText('9007199254740991000')
    await expect(tool.getByTestId('har-row')).toHaveCount(25)
    await expect(tool.getByTestId('har-row').first().locator('td').first()).toHaveText('1000')
    await tool.getByRole('button', { name: t.next, exact: true }).click()
    await expect(tool.getByTestId('har-row').first().locator('td').first()).toHaveText('975')
    await tool.getByLabel(t.filter, { exact: true }).selectOption('errors')
    await expect(tool.getByText(t.page.replace('{page}', '1').replace('{pages}', '20').replace('{count}', '500'), { exact: true })).toBeVisible()
    await tool.getByLabel(t.filter, { exact: true }).selectOption('unanswered')
    await expect(tool.getByTestId('har-row')).toHaveCount(0)
    await tool.getByLabel(t.filter, { exact: true }).selectOption('all')
    expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue()).requests).toHaveLength(1000)
    for (const label of [t.report, t.json]) {
      const output = tool.getByRole('textbox', { name: label, exact: true })
      expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
      await output.focus(); await page.keyboard.press('Control+End')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      await page.keyboard.press('Control+Home')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    }
    const region = tool.getByRole('region', { name: t.table, exact: true })
    expect(await region.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(512)
    await region.focus(); await page.keyboard.press('PageDown')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    if (width === 390) {
      await page.keyboard.press(locale === 'ar' ? 'ArrowLeft' : 'ArrowRight')
      await expect.poll(() => region.evaluate(el => Math.abs(el.scrollLeft))).toBeGreaterThan(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await region.evaluate(el => el.scrollTo(0, 0))
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-large.png`), fullPage: true })
  }
})

test('clearing or editing while a file loads prevents stale file content from returning', async ({ page }) => {
  await page.goto(path)
  const t = messages('en').har, w = workbench('en'), tool = page.locator(`[data-tool="${id}"]`)
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer
    const state = window as unknown as { finishRead: () => void; completedReads: number }
    state.completedReads = 0
    File.prototype.arrayBuffer = async function () {
      await new Promise<void>(resolve => { state.finishRead = resolve })
      const bytes = await original.call(this)
      state.completedReads++
      return bytes
    }
  })
  for (const action of ['clear', 'edit']) {
    await tool.getByLabel(t.file, { exact: true }).setInputFiles({ name: 'delayed.har', mimeType: 'application/json', buffer: Buffer.from(wrap([entry()])) })
    await expect(tool.getByText(t.loading, { exact: true })).toBeVisible()
    await expect(tool.getByRole('button', { name: t.run, exact: true })).toBeDisabled()
    const input = tool.getByRole('textbox', { name: t.input, exact: true })
    if (action === 'clear') await tool.getByRole('button', { name: w.clear, exact: true }).click()
    else await input.fill(wrap([]))
    await page.evaluate(() => (window as unknown as { finishRead: () => void }).finishRead())
    await expect.poll(() => page.evaluate(() => (window as unknown as { completedReads: number }).completedReads)).toBe(action === 'clear' ? 1 : 2)
    await expect(input).toHaveValue(action === 'clear' ? '' : wrap([]))
    await expect(tool.getByText(t.loaded, { exact: true })).toHaveCount(0)
    await expect(tool.getByTestId('har-result')).toHaveCount(0)
  }
})
