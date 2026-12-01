import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales } from '../src/i18n/config'

const id = 'csv-pivot-table'
const path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench

test('keyboard discovery, count and sum, validation, export and saved navigation on desktop', async ({ page }, info) => {
  const t = messages('en').csvPivotTable
  const w = workbench('en')
  const errors: string[] = []
  const pages: string[] = []
  const api: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) pages.push(pathname)
    if (pathname.startsWith('/api/')) api.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(pages).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('crosstab')
  await dialog.locator(`a[href="${path}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('CSV Pivot Table')
  expect(pages).toHaveLength(1)

  const tool = page.locator(`[data-tool="${id}"]`)
  const source = tool.getByRole('textbox', { name: t.source })
  const column = tool.getByRole('combobox', { name: t.column })
  const method = tool.getByRole('combobox', { name: t.method })
  const values = tool.getByRole('combobox', { name: t.value })
  const load = tool.getByRole('button', { name: t.load, exact: true })
  const run = tool.getByRole('button', { name: t.run, exact: true })
  const result = tool.getByRole('table')
  const alert = tool.getByRole('alert')

  await tool.getByRole('button', { name: w.example }).press('Enter')
  await expect(source).toBeFocused()
  await load.press('Enter')
  await run.press('Enter')
  await expect(result.locator('tfoot td')).toHaveText(['3', '3', '6'])
  await expect(result.getByRole('row', { name: /^East/ }).getByRole('cell')).toHaveText(['2', '1', '3'])
  await method.selectOption('sum')
  await expect(result).toHaveCount(0)
  await run.press('Enter')
  await expect(result.locator('tfoot td')).toHaveText(['240', '265', '505'])
  await expect(result.getByRole('row', { name: /^North/ }).getByRole('cell')).toHaveText(['', '0', '0'])
  await page.screenshot({ path: info.outputPath('en-desktop-sum.png'), fullPage: true, animations: 'disabled' })
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: t.download, exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('pivot-table.csv')
  expect(readFileSync((await download.path())!, 'utf8')).toBe('Region,Q1,Q2,Total\r\nEast,150,155,305\r\nWest,90,110,200\r\nNorth,,0,0\r\nTotal,240,265,505')

  await column.selectOption('0')
  await run.click()
  await expect(alert).toHaveText(t.errors.fields)
  await expect(tool.getByRole('combobox', { name: t.row })).toBeFocused()
  await column.selectOption('1')
  await values.selectOption('0')
  await run.click()
  await expect(alert).toHaveText(t.errors.number.replace('{record}', '2'))
  await expect(values).toBeFocused()
  await expect(values).toHaveAccessibleDescription(t.errors.number.replace('{record}', '2'))
  await expect(result).toHaveCount(0)

  await source.fill('Team;State;Hours\nRed;Done;3\nBlue;Open;4')
  await load.click()
  await expect(alert).toHaveText(t.errors.columns)
  await tool.getByRole('combobox', { name: t.delimiter }).selectOption(';')
  await load.click()
  await method.selectOption('sum')
  await run.click()
  await expect(result.locator('tfoot td')).toHaveText(['3', '4', '7'])
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(source).toHaveValue('')
  await expect(result).toHaveCount(0)
  expect(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('Team;State;Hours')))).toBe(false)

  await page.goto('/')
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(errors).toEqual([])
  expect(api).toEqual([])
})

for (const locale of locales) {
  test(`${locale} localized discovery, aggregate, error and expanded FAQ on mobile`, async ({ page }, info) => {
    const prefix = locale === 'en' ? '' : `/${locale}`
    const dict = messages(locale)
    const t = dict.csvPivotTable
    const content = dict.tools[id]
    const w = workbench(locale)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: locale === 'ar' || locale === 'hi' ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(`${prefix}/`)
    await page.getByTestId('tool-search').fill(content.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()

    const tool = page.locator(`[data-tool="${id}"]`)
    const source = tool.getByRole('textbox', { name: t.source })
    const load = tool.getByRole('button', { name: t.load, exact: true })
    await expect(source).toHaveAttribute('dir', 'ltr')
    await tool.getByRole('button', { name: w.example }).click()
    await load.click()
    await tool.getByRole('combobox', { name: t.method }).selectOption('sum')
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByRole('table').locator('tfoot td').last()).toHaveText('505')
    await expect(tool.getByRole('button', { name: t.download, exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })

    await source.fill('Team,Status\n"unclosed,Open')
    await load.click()
    await expect(source).toBeFocused()
    await expect(source).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByRole('alert')).toHaveText(t.errors.invalid)
    await expect(tool.getByRole('table')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (['zh', 'ar'].includes(locale)) await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true, animations: 'disabled' })
  })
}

test('50-by-50 table scrolls inside the result at mobile and desktop widths in both themes', async ({ page }, info) => {
  const data = ['Team,Status', ...Array.from({ length: 50 }, (_, index) => `Queue ${index},Detailed status label ${index}`)].join('\n')
  const t = messages('en').csvPivotTable
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(path)
  const source = page.getByRole('textbox', { name: t.source })
  const load = page.getByRole('button', { name: t.load, exact: true })
  const run = page.getByRole('button', { name: t.run, exact: true })
  const region = page.getByRole('region', { name: t.result, exact: true })
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await source.fill(data)
      await load.click()
      await run.click()
      await expect(region.locator('tbody tr')).toHaveCount(50)
      await expect(region.locator('thead th')).toHaveCount(52)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await region.focus()
      await region.press('ArrowRight')
      await expect.poll(() => region.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
      await region.press('ArrowDown')
      await expect.poll(() => region.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
      await region.evaluate(element => element.scrollTo({ left: 0, top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`en-${width}-${theme.toLowerCase()}-wide.png`), fullPage: true, animations: 'disabled' })
    }
  }
  await source.fill(`${data}\nOverflow,Done`)
  await load.click()
  await run.click()
  await expect(page.getByRole('alert')).toHaveText(t.errors.groups)
  await expect(region).toHaveCount(0)
})
