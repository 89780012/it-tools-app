import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
const id = 'posix-path-resolver', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/posix-path-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const absoluteExample = '/app/assets/logo.svg\n/app/src/utils/parse.ts\n/etc/hosts\n/app/src\n/tmp'
const relativeExample = '../assets/logo.svg\nutils/parse.ts\n../../etc/hosts\n.\n../../tmp'

test('path success, errors, exact exports, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').posixPath, errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill('POSIX')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), base = tool.locator('#path-base'), input = tool.locator('#path-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(base).toHaveAccessibleName(t.base); await expect(input).toHaveAccessibleName(t.input)
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.empty)
  await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await run.focus(); await page.keyboard.press('Enter')
  const absolute = tool.getByRole('textbox', { name: t.absoluteOutput, exact: true })
  const relative = tool.getByRole('textbox', { name: t.relativeOutput, exact: true })
  const json = tool.getByRole('textbox', { name: t.json, exact: true })
  await expect(absolute).toHaveValue(absoluteExample); await expect(relative).toHaveValue(relativeExample)
  const result = JSON.parse(await json.inputValue())
  expect(result.base).toBe('/app/src'); expect(result.paths).toHaveLength(5)
  expect(result.paths.map((p: { absolute: string }) => p.absolute).join('\n')).toBe(absoluteExample)
  expect(result.paths.map((p: { original: string }) => p.original).join('\n')).toBe(await input.inputValue())
  await expect(tool.getByRole('row')).toHaveCount(6)
  for (const [field, filename] of [[absolute, 'absolute-paths.txt'], [relative, 'relative-paths.txt'], [json, 'posix-paths.json']] as const) {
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
  await base.fill('relative/base'); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await run.click(); await expect(base).toBeFocused(); await expect(base).toHaveAttribute('aria-invalid', 'true')
  await expect(tool.getByRole('alert')).toHaveText(t.errors.baseAbsolute)
  await expect(base).toHaveAttribute('aria-describedby', 'path-base-hint path-error')
  await base.fill('/' + 'x'.repeat(4096)); await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.limit.replace('{limit}', '4096'))
  await base.fill('/app/src')
  for (const [value, code, line] of [
    ['', 'empty', 0], ['ok\nbad\tname', 'characters', 2], ['x'.repeat(4097), 'pathLength', 1],
    ['x'.repeat(20001), 'limit', 0], ['a' + '\n'.repeat(100), 'lines', 0],
  ] as const) {
    await input.fill(value); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{limit}', '20000') + (line ? ' ' + t.atLine.replace('{line}', String(line)) : ''))
    await expect(input).toBeFocused(); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  await input.fill(' x \n../A\n/\n../../../../root\n~/$HOME\nC:\\tmp')
  await run.click()
  await expect(absolute).toHaveValue('/app/src/ x \n/app/A\n/\n/root\n/app/src/~/$HOME\n/app/src/C:\\tmp')
  const maximum = Array(5).fill('x'.repeat(3999)).join('\n') + '\n'
  await input.fill(maximum); await run.click(); expect(JSON.parse(await json.inputValue()).paths).toHaveLength(5)
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(base).toBeFocused(); await expect(base).toHaveValue(''); await expect(input).toHaveValue('')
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
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('relative/base')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

test('12 languages: search, mobile success/error/help, labels and SEO', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.posixPath, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`, w = workbench(locale)
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), base = tool.locator('#path-base'), input = tool.locator('#path-input')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(base).toHaveAccessibleName(t.base); await expect(input).toHaveAccessibleName(t.input)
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
    await expect(tool.getByRole('status').first()).toHaveText(t.complete.replace('{count}', '5'))
    await expect(tool.getByRole('textbox', { name: t.absoluteOutput, exact: true })).toHaveValue(absoluteExample)
    await expect(tool.getByRole('textbox', { name: t.relativeOutput, exact: true })).toHaveValue(relativeExample)
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['syntaxHelp', 'scopeHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    await input.fill('ok\nbad\tpath'); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.characters + ' ' + t.atLine.replace('{line}', '2'))
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', 'path-paths-hint path-error')
    expect(await tool.innerText()).not.toMatch(/posixPath\.|tools\.posix-path-resolver|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await base.fill('relative'); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.baseAbsolute); await expect(base).toBeFocused()
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(base).toHaveValue(''); await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('100 paths: keyboard scrolling, desktop/mobile, RTL, light/dark', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).posixPath
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.locator('#path-base').fill('/' + 'b'.repeat(4095))
    await tool.locator('#path-input').fill(Array.from({ length: 100 }, (_, i) => `./${i}/${'x'.repeat(150)}`).join('\n'))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByRole('row')).toHaveCount(101)
    await expect(tool.getByText(t.tableHint, { exact: true })).toBeVisible()
    expect(await tool.locator('tbody tr').first().evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(80)
    const region = tool.getByRole('region', { name: t.table }), output = tool.getByRole('textbox', { name: t.json, exact: true })
    expect(await region.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(288)
    await region.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBe(0)
    const parsed = JSON.parse(await output.inputValue())
    expect(parsed.paths).toHaveLength(100)
    await expect(tool.locator('tbody tr').first().locator('td').nth(1).locator('div')).toHaveAttribute('title', parsed.paths[0].absolute)
    expect(await tool.getByRole('region', { name: t.normalizedBase, exact: true }).evaluate(el => el.clientHeight)).toBeLessThanOrEqual(128)
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-max.png`), fullPage: true })
  }
})
