import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'ipv4-cidr-subtractor', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/cidr-subtract-additions/${locale}.json`, 'utf8'))
const sample = '192.168.0.0/26\n192.168.0.128/26\n192.168.0.192/29\n192.168.0.201/32\n192.168.0.202/31\n192.168.0.204/30\n192.168.0.208/28\n192.168.0.224/27'

test('CIDR difference, errors, keyboard, exact exports and saved discovery', async ({ page }, info) => {
  const t = messages('en').cidrSubtract, errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-network').click()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-network').click()
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(visibleToolsConfig.find(group => group.id === 'network')!.tools.length)
  await page.getByTestId('tool-search').fill('CIDR subtract')
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(1)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), base = tool.locator('#cidr-base'), exclude = tool.locator('#cidr-exclude')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
  await expect(base).toBeFocused()
  await expect(base).toHaveAttribute('aria-invalid', 'true')
  await expect(base).toHaveAttribute('aria-describedby', 'cidr-base-hint cidr-base-error')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(base).toBeFocused()
  await run.focus(); await page.keyboard.press('Enter')
  await expect(tool.getByRole('textbox', { name: t.output, exact: true })).toHaveValue(sample)
  for (const [key, value] of Object.entries({ baseCount: 256, removedCount: 65, remainingCount: 191, blockCount: 8, normalizedCount: 0 }))
    await expect(tool.getByTestId(`cidr-${key}`)).toHaveText(String(value))
  for (const [label, filename] of [[t.output, 'ipv4-cidr-difference.txt'], [t.report, 'ipv4-cidr-report.txt']]) {
    const output = tool.getByRole('textbox', { name: label, exact: true }), value = await output.inputValue(), controls = output.locator('../..')
    expect(value).toContain(sample)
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
  for (const [field, value, code, line] of [
    [exclude, '192.168.0.0/33', 'invalid', 1], [exclude, '\n01.2.3.4', 'invalid', 2],
    [base, '::1', 'invalid', 1], [base, 'x'.repeat(20001), 'inputLimit', 0],
    [exclude, '\n'.repeat(256), 'lineLimit', 0],
  ] as const) {
    await base.fill('192.168.0.0/24'); await exclude.fill('')
    await field.fill(value)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', String(line)))
    await expect(field).toBeFocused()
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await base.fill('192.168.0.99/24'); await exclude.fill('192.168.0.0/25\n192.168.0.64/26\n203.0.113.0/24'); await run.click()
  await expect(tool.getByRole('textbox', { name: t.output, exact: true })).toHaveValue('192.168.0.128/25')
  await expect(tool.getByTestId('cidr-normalizedCount')).toHaveText('1')
  await base.fill('255.255.255.255'); await exclude.fill('0.0.0.0/0'); await run.click()
  await expect(tool.getByRole('status').first()).toHaveText(t.none)
  const emptyOutput = tool.getByRole('textbox', { name: t.output, exact: true })
  await expect(emptyOutput).toHaveValue('')
  const emptyDownload = page.waitForEvent('download')
  await emptyOutput.locator('../..').getByRole('button', { name: 'Download', exact: true }).click()
  expect(readFileSync((await (await emptyDownload).path())!, 'utf8')).toBe('')
  await base.fill('0.0.0.0/0'); await exclude.fill(''); await run.click()
  await expect(tool.getByTestId('cidr-remainingCount')).toHaveText('4294967296')
  await expect(emptyOutput).toHaveValue('0.0.0.0/0')
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(base).toHaveValue(''); await expect(exclude).toHaveValue(''); await expect(base).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('CIDR subtract')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(errors).toEqual([])
})

test('12 languages: mobile discovery, SEO, localized help, reports and errors', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.cidrSubtract, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
    const w = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), base = tool.locator('#cidr-base'), exclude = tool.locator('#cidr-exclude'), run = tool.getByRole('button', { name: t.run, exact: true })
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
    await expect(base).toHaveAccessibleName(t.base); await expect(exclude).toHaveAccessibleName(t.exclude)
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    await expect(tool.getByRole('textbox', { name: t.output, exact: true })).toHaveValue(sample)
    expect(await tool.getByRole('textbox', { name: t.report, exact: true }).inputValue()).toContain(t.scopeHelp)
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    await expect(tool.getByText(t.formatHelp, { exact: true })).toBeVisible()
    expect(await tool.innerText()).not.toMatch(/cidrSubtract\.|tools\.ipv4-cidr-subtractor|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-results.png`), fullPage: true })
    for (const [field, value, code] of [[base, '', 'required'], [exclude, '1.2.3.4/33', 'invalid'], [exclude, 'x'.repeat(20001), 'inputLimit'], [exclude, '\n'.repeat(256), 'lineLimit']] as const) {
      await base.fill('192.0.2.0/24'); await exclude.fill(''); await field.fill(value); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', '1')); await expect(field).toBeFocused()
    }
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(base).toHaveValue(''); await expect(exclude).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('desktop/mobile, light/dark, RTL and bounded output at maximum line count', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const t = messages(locale).cidrSubtract, tool = page.locator(`[data-tool="${id}"]`), base = tool.locator('#cidr-base'), exclude = tool.locator('#cidr-exclude')
    await base.fill('0.0.0.0/0' + ' '.repeat(19991))
    await exclude.fill(Array.from({ length: 256 }, (_, i) => `10.${i}.0.1`).join('\n'))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('cidr-remainingCount')).toHaveText('4294967040')
    const output = tool.getByRole('textbox', { name: t.output, exact: true })
    expect((await output.inputValue()).split('\n').length).toBeGreaterThan(1000)
    expect(await output.evaluate(element => element.clientHeight)).toBeLessThanOrEqual(256)
    expect(await output.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true)
    await output.focus(); await page.keyboard.press('PageDown')
    await expect(output).toBeFocused()
    await expect.poll(() => output.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-max.png`), fullPage: true })
  }
})
