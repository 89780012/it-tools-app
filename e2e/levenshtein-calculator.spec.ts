import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
const id = 'levenshtein-calculator', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/levenshtein-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench

test('edit distance, empty texts, errors, exports, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').levenshtein, errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await page.getByTestId('tool-search').fill('edit distance')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), source = tool.locator('#levenshtein-source'), target = tool.locator('#levenshtein-target')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(source).toHaveAccessibleName(t.source); await expect(target).toHaveAccessibleName(t.target)
  await run.click()
  await expect(tool.getByTestId('levenshtein-distance')).toHaveText('0')
  await expect(tool.getByTestId('levenshtein-similarity')).toHaveText('100%')
  await expect(tool.getByText(t.noSteps, { exact: true })).toBeVisible()
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(source).toBeFocused()
  await run.focus(); await page.keyboard.press('Enter')
  await expect(tool.getByTestId('levenshtein-distance')).toHaveText('3')
  await expect(tool.getByTestId('levenshtein-similarity')).toHaveText('57.14%')
  await expect(tool.getByTestId('levenshtein-replace')).toHaveText('2')
  await expect(tool.getByTestId('levenshtein-insert')).toHaveText('1')
  await expect(tool.getByRole('region', { name: t.alignment }).locator('tbody tr')).toHaveCount(7)
  const output = tool.getByRole('textbox', { name: t.report, exact: true }), value = await output.inputValue()
  expect(value).toContain('"kitten"'); expect(value).toContain('"sitting"'); expect(value).toContain(t.rulesHelp)
  const controls = output.locator('../..')
  await controls.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(controls.getByRole('status')).toHaveText('Copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
  const pending = page.waitForEvent('download')
  await controls.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('levenshtein-report.txt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  await page.screenshot({ path: info.outputPath('en-desktop-results.png'), fullPage: true })
  await source.fill('😀'); await target.fill('')
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await run.click(); await expect(tool.getByTestId('levenshtein-distance')).toHaveText('1')
  await expect(tool.getByTestId('levenshtein-sourceLength')).toHaveText('1')
  await expect(tool.getByTestId('levenshtein-targetLength')).toHaveText('0')
  await source.fill('e\u0301'); await target.fill('é'); await run.click()
  await expect(tool.getByTestId('levenshtein-distance')).toHaveText('2')
  for (const input of [source, target]) {
    await source.fill('ok'); await target.fill('ok'); await input.fill('a'.repeat(257)); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.limit)
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(source).toHaveValue(''); await expect(target).toHaveValue(''); await expect(source).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Levenshtein')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  const storage = await page.evaluate(() => JSON.stringify(localStorage))
  expect(storage).not.toContain('kitten'); expect(storage).not.toContain('sitting')
  expect(errors).toEqual([])
})

test('12 languages: mobile search, localized success, help, errors and SEO', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.levenshtein, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`, w = workbench(locale)
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), source = tool.locator('#levenshtein-source'), target = tool.locator('#levenshtein-target')
    const run = tool.getByRole('button', { name: t.run, exact: true })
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
    await expect(tool.getByTestId('levenshtein-distance')).toHaveText('3')
    await expect(tool.getByTestId('levenshtein-sourceLength')).toHaveText('6')
    await expect(tool.getByTestId('levenshtein-targetLength')).toHaveText('7')
    await expect(tool.getByRole('status').first()).toHaveText(t.complete)
    expect(await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()).toContain(t.scoreHelp)
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    await expect(tool.getByText(t.unicodeHelp, { exact: true })).toBeVisible()
    expect(await tool.innerText()).not.toMatch(/levenshtein\.|tools\.levenshtein-calculator|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-results.png`), fullPage: true })
    for (const input of [source, target]) {
      await source.fill(''); await target.fill(''); await input.fill('😀'.repeat(257)); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors.limit); await expect(input).toBeFocused()
    }
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(source).toHaveValue(''); await expect(target).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('maximum input, keyboard scrolling, desktop/mobile, RTL and both themes', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).levenshtein
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`), source = tool.locator('#levenshtein-source'), target = tool.locator('#levenshtein-target')
    await source.fill('😀'.repeat(256)); await target.fill('中'.repeat(256))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('levenshtein-distance')).toHaveText('256')
    await expect(tool.getByTestId('levenshtein-sourceLength')).toHaveText('256')
    await expect(tool.getByTestId('levenshtein-targetLength')).toHaveText('256')
    const region = tool.getByRole('region', { name: t.alignment })
    await expect(region.locator('tbody tr')).toHaveCount(256)
    expect(await region.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(320)
    await region.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    const output = tool.getByRole('textbox', { name: t.report, exact: true })
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-max.png`), fullPage: true })
  }
})
