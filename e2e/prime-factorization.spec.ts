import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
const id = 'prime-factorization', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/prime-factorization-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const expected = { number: '360', factors: [{ prime: '2', exponent: 3 }, { prime: '3', exponent: 2 }, { prime: '5', exponent: 1 }], divisorCount: '24', totient: '96' }

test('factorization: success, failures, exact exports, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').primeFactorization, errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#factor-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.input)
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.empty)
  await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAttribute('aria-describedby', 'factor-hint factor-error')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await run.focus(); await page.keyboard.press('Enter')
  const powers = tool.getByRole('textbox', { name: t.powers, exact: true })
  const report = tool.getByRole('textbox', { name: t.report, exact: true })
  const json = tool.getByRole('textbox', { name: t.json, exact: true })
  await expect(powers).toHaveValue('2^3 × 3^2 × 5')
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  expect(await report.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true)
  expect(await json.evaluate(el => el.clientHeight)).toBeGreaterThanOrEqual(240)
  await expect(tool.getByRole('row')).toHaveCount(4)
  await expect(report).toHaveValue('Number: 360\nPrime powers: 2^3 × 3^2 × 5\nExpanded product: 2 × 2 × 2 × 3 × 3 × 5\nClassification: Composite number\nPositive divisor count: 24\nEuler’s totient φ(n): 96')
  for (const [field, filename] of [[powers, 'prime-factors.txt'], [report, 'factorization-report.txt'], [json, 'factorization.json']] as const) {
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
  for (const [value, code] of [['', 'empty'], ['12.3', 'integer'], ['-2', 'integer'], ['٢', 'integer'], ['1e12', 'integer'], ['1', 'range'], ['1000000000001', 'range'], ['0'.repeat(201), 'length']] as const) {
    await input.fill(value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(input).toBeFocused()
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  for (const [value, number, expression, count, phi] of [
    [' 0002 ', '2', '2', '2', '1'],
    ['999999999989', '999999999989', '999999999989', '2', '999999999988'],
    ['999966000289', '999966000289', '999983^2', '3', '999965000306'],
    ['1000000000000', '1000000000000', '2^12 × 5^12', '169', '400000000000'],
    ['0'.repeat(199) + '2', '2', '2', '2', '1'],
  ]) {
    await input.fill(value); await input.press('Enter')
    await expect(powers).toHaveValue(expression)
    expect(JSON.parse(await json.inputValue())).toMatchObject({ number, divisorCount: count, totient: phi })
    await expect(tool.getByRole('status').first()).toHaveText(count === '2' ? t.prime : t.composite)
  }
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
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('999966000289')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

test('12 languages: search, mobile success and errors, help, localized report and SEO', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.primeFactorization, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`, w = workbench(locale)
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#factor-input')
    const run = tool.getByRole('button', { name: t.run, exact: true })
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
    await expect(tool.getByRole('status').first()).toHaveText(t.composite)
    expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())).toEqual(expected)
    const report = tool.getByRole('textbox', { name: t.report, exact: true })
    await expect(report).toHaveValue(`${t.number}: 360\n${t.powers}: 2^3 × 3^2 × 5\n${t.expanded}: 2 × 2 × 2 × 3 × 3 × 5\n${t.classification}: ${t.composite}\n${t.divisorCount}: 24\n${t.totient}: 96`)
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['syntaxHelp', 'mathHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    for (const [value, code] of [['1.5', 'integer'], ['1', 'range'], ['0'.repeat(201), 'length'], ['', 'empty']] as const) {
      await input.fill(value); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    expect(await tool.innerText()).not.toMatch(/primeFactorization\.|tools\.prime-factorization|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('bounded results: desktop/mobile, RTL, light/dark and keyboard scrolling', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).primeFactorization
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#factor-input')
    // Product of the first 11 primes: the maximum possible number of distinct factors below 10^12.
    await input.fill('200560490130'); await input.press('Enter')
    await expect(tool.getByRole('row')).toHaveCount(12)
    const region = tool.getByRole('region', { name: t.factors })
    expect(await region.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    await region.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBe(0)
    const output = tool.getByRole('textbox', { name: t.json, exact: true })
    expect(JSON.parse(await output.inputValue()).factors).toHaveLength(11)
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-many-factors.png`), fullPage: true })
    await input.fill('1000000000000'); await input.press('Enter')
    await expect(tool.getByRole('textbox', { name: t.powers, exact: true })).toHaveValue('2^12 × 5^12')
    await expect(tool.getByTestId('factor-totient')).toHaveText('400000000000')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  }
})
