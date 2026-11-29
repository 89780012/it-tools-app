import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'hsts-analyzer', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/hsts-additions/${locale}.json`, 'utf8'))

test('HSTS policies, errors, keyboard, exports and saved discovery', async ({ page }, info) => {
  const t = messages('en').hsts, errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-api').click()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page).toHaveURL(/category=api/)
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(visibleToolsConfig.find(group => group.id === 'api')!.tools.length)
  await expect(page.getByTestId('tool-card-stream-debugger')).toBeVisible()
  await page.getByTestId('tool-search').fill('hsts preload')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#hsts-header')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(tool.getByTestId('hsts-seconds')).toHaveText('31536000')
  await expect(tool.getByTestId('hsts-duration')).toHaveText('365 d, 0 h, 0 min, 0 s')
  await expect(tool.getByTestId('hsts-status')).toHaveText(t.enabled)
  await expect(tool.getByTestId('hsts-eligibility')).toHaveText(t.yes)
  for (const [label, filename] of [[t.normalized, 'strict-transport-security.txt'], [t.report, 'hsts-report.txt']]) {
    const output = tool.getByRole('textbox', { name: label, exact: true }), value = await output.inputValue()
    expect(value).toContain('max-age=31536000; includeSubDomains; preload')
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
  await input.fill('max-age=0; includeSubDomains; preload')
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await run.click()
  await expect(tool.getByTestId('hsts-status')).toHaveText(t.disabled)
  await expect(tool.getByTestId('hsts-eligibility')).toHaveText(t.no)
  await input.fill('MAX-AGE="0090061"; example="semi;colon"; preload=1')
  await run.click()
  await expect(tool.getByTestId('hsts-duration')).toHaveText('1 d, 1 h, 1 min, 1 s')
  await expect(tool.getByTestId('hsts-preload')).toHaveText(t.no)
  await expect(tool.getByTestId('hsts-extensions')).toHaveText('example, preload')
  await expect(tool.getByRole('textbox', { name: t.normalized, exact: true })).toHaveValue('max-age=90061; example="semi;colon"; preload=1')
  for (const [value, code] of [
    ['max-age=-1', 'maxAge'], ['max-age=1; MAX-AGE=2', 'duplicate'],
    ['max-age=1; x; X', 'duplicate'], ['max-age=1; includeSubDomains=1', 'subdomains'],
    ['Strict-Transport-Security: max-age=1', 'syntax'], ['max-age="1', 'syntax'],
    ['max-age=1, preload', 'syntax'], ['max-age=１', 'syntax'],
    ['max-age=' + '9'.repeat(101), 'limit'], ['a'.repeat(8193), 'limit'],
    ['max-age=1;' + Array.from({ length: 50 }, (_, i) => `x${i}`).join(';'), 'limit'],
  ]) {
    await input.fill(value)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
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
  await dialog.getByRole('textbox').fill('Strict-Transport-Security')
  await dialog.locator(`a[href="${path}"]`).focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(errors).toEqual([])
})

test('12 languages: mobile discovery, policy results, errors, help and SEO', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.hsts, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#hsts-header')
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    await expect(input).toHaveAccessibleName(t.header)
    await expect(input).toHaveAttribute('dir', 'ltr')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await input.fill('max-age=31536000; includeSubDomains; preload')
    await run.click()
    await expect(tool.getByTestId('hsts-status')).toHaveText(t.enabled)
    await expect(tool.getByTestId('hsts-eligibility')).toHaveText(t.yes)
    const report = await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()
    expect(report).toContain(`${t.seconds}: 31536000`)
    expect(report).toContain(t.scopeHelp)
    await tool.locator('summary').focus()
    await page.keyboard.press('Enter')
    for (const key of ['formatHelp', 'semanticsHelp', 'scopeHelp']) await expect(tool.locator('details').getByText(t[key], { exact: true })).toBeVisible()
    expect(await tool.innerText()).not.toMatch(/hsts\.|tools\.hsts-analyzer|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-results.png`), fullPage: true })
    for (const [value, code] of [
      ['', 'required'], ['max-age=-1', 'maxAge'], ['max-age=1; MAX-AGE=2', 'duplicate'],
      ['max-age=1; includeSubDomains=1', 'subdomains'], ['max-age="1', 'syntax'], ['a'.repeat(8193), 'limit'],
    ]) {
      await input.fill(value)
      await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
      await expect(input).toBeFocused()
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    if (locale === 'zh') await page.screenshot({ path: info.outputPath('zh-mobile-error.png'), fullPage: true })
    await input.fill('max-age=0; includeSubDomains; preload')
    await run.click()
    await expect(tool.getByTestId('hsts-status')).toHaveText(t.disabled)
    await expect(tool.getByTestId('hsts-eligibility')).toHaveText(t.no)
  }
  expect(errors).toEqual([])
})

test('light/dark themes on desktop/mobile, RTL and large exact values', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const t = messages(locale).hsts, tool = page.locator(`[data-tool="${id}"]`)
    const source = 'max-age=' + '9'.repeat(100) + '; includeSubDomains; preload; x="' + 'a; '.repeat(2000) + '"'
    await tool.locator('#hsts-header').fill(source)
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('hsts-seconds')).toHaveText('9'.repeat(100))
    await expect(tool.getByTestId('hsts-eligibility')).toHaveText(t.yes)
    expect(await tool.getByRole('textbox', { name: t.normalized, exact: true }).inputValue()).toBe(source)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}.png`), fullPage: true })
  }
})
