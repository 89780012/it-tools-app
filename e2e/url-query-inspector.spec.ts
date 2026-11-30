import { test, expect } from '@playwright/test'
import { locales } from '../src/i18n/config'
import { readFileSync } from 'node:fs'

const id = 'url-query-inspector', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const example = 'https://example.test/search?q=hello+world&tag=dev&tag=tools&empty=&flag&encoded=%E2%9C%93'

test('query inspection success, error, exports, search and keyboard', async ({ page }) => {
  const t = messages('en').urlQuery
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#query-input')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused()
  await tool.getByRole('button', { name: t.run, exact: true }).click()
  await expect(tool.getByTestId('query-result')).toBeVisible()
  await expect(tool.getByRole('status').first()).toHaveText(t.count.replace('{count}', '6'))
  await expect(tool.getByRole('cell', { name: 'hello world', exact: true })).toBeVisible()
  const normalized = tool.getByRole('textbox', { name: t.normalized, exact: true })
  await expect(normalized).toHaveValue('?q=hello+world&tag=dev&tag=tools&empty=&flag&encoded=%E2%9C%93')
  await tool.getByRole('button', { name: 'Copy', exact: true }).first().click()
  await expect(tool.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible()
  const downloadWait = page.waitForEvent('download')
  await tool.getByRole('button', { name: 'Download', exact: true }).first().click()
  expect((await downloadWait).suggestedFilename()).toBe('query-string.txt')
  await input.fill('x=%ZZ')
  await tool.getByRole('button', { name: t.run, exact: true }).click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.encoding.replace('{position}', '0'))
  await expect(input).toBeFocused()
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toHaveValue('')
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
})

test('all locales, RTL, themes and bounded table remain usable', async ({ page }) => {
  for (const locale of locales) {
    const m = messages(locale), t = m.urlQuery, prefix = locale === 'en' ? '' : `/${locale}`
    await page.setViewportSize({ width: locale === 'ar' ? 390 : 1100, height: 900 })
    await page.goto(`${prefix}${path}`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('heading', { name: m.tools[id].name, exact: true })).toBeVisible()
    await page.locator('#query-input').fill(`a=1&b=${'x'.repeat(20)}&flag`)
    await page.getByRole('button', { name: t.run, exact: true }).click()
    await expect(page.getByTestId('query-result')).toBeVisible()
    await page.locator('summary').focus(); await page.keyboard.press('Enter')
    await expect(page.locator(`[data-tool="${id}"] details`).getByText(t.formatHelp, { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: `test-results/automation/${id}-${locale}.png`, fullPage: true })
  }
  for (const theme of ['light', 'dark']) {
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(path)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    await page.locator('#query-input').fill('theme=checked')
    await page.getByRole('button', { name: messages('en').urlQuery.run, exact: true }).click()
    await expect(page.getByTestId('query-result')).toBeVisible()
  }
})
