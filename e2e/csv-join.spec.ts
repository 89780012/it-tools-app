import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales } from '../src/i18n/config'

const id = 'csv-join'
const path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench

test('desktop keyboard search, all join modes, CSV download, and saved navigation', async ({ page }, info) => {
  const t = messages('en').csvJoin
  const w = workbench('en')
  const errors: string[] = []
  const pageChunks: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) pageChunks.push(pathname)
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(pageChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('CSV lookup')
  await dialog.locator(`a[href="${path}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  expect(pageChunks).toHaveLength(1)

  const tool = page.locator(`[data-tool="${id}"]`)
  const left = tool.getByRole('textbox', { name: t.leftSource })
  const right = tool.getByRole('textbox', { name: t.rightSource })
  const load = tool.getByRole('button', { name: t.load })
  const join = tool.getByRole('button', { name: t.join })
  const mode = tool.getByRole('combobox', { name: t.mode })
  const rows = tool.locator('tbody tr')
  const downloadButton = tool.getByRole('button', { name: t.download })
  await tool.getByRole('button', { name: w.example }).press('Enter')
  await expect(left).toBeFocused()
  await load.press('Enter')
  await tool.getByRole('combobox', { name: t.leftKey }).selectOption({ label: 'customer_id' })
  await join.press('Enter')
  await expect(rows).toHaveCount(4)
  await expect(rows.last().getByRole('cell')).toHaveText(['O-104', 'C04', '12', '', '', ''])
  await mode.selectOption('inner')
  await expect(downloadButton).toHaveCount(0)
  await join.press('Enter')
  await expect(rows).toHaveCount(3)
  await mode.selectOption('full')
  await join.press('Enter')
  await expect(rows).toHaveCount(5)
  await expect(rows.last().getByRole('cell')).toHaveText(['', '', '', 'C03', 'Sofia', 'Lisbon'])

  const pending = page.waitForEvent('download')
  await downloadButton.click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('joined.csv')
  expect(readFileSync((await download.path())!, 'utf8')).toBe([
    'left.order_id,left.customer_id,left.amount,right.id,right.customer,right.city',
    'O-101,C01,42,C01,Ada,London', 'O-102,C02,15,C02,Lin,Taipei', 'O-103,C01,30,C01,Ada,London', 'O-104,C04,12,,,', ',,,C03,Sofia,Lisbon',
  ].join('\r\n'))

  await left.fill(`key;item\n${'repeat;A\n'.repeat(101)}`)
  await right.fill(`key;stock\n${'repeat;B\n'.repeat(100)}`)
  await tool.getByRole('combobox', { name: t.delimiter }).selectOption(';')
  await load.click()
  await join.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.outputLimit)
  await expect(downloadButton).toHaveCount(0)
  const columns = ['key', ...Array.from({ length: 7 }, (_, index) => `data${index}`)]
  const data = [columns.join(';'), ...Array.from({ length: 25 }, (_, index) => [`key${index}`, ...columns.slice(1)].join(';'))].join('\n')
  await left.fill(data)
  await right.fill(data)
  await load.click()
  await join.click()
  await expect(rows).toHaveCount(20)
  await expect(tool.getByRole('columnheader')).toHaveCount(12)
  await expect(tool.getByRole('columnheader', { name: 'right.key', exact: true })).toHaveCount(1)
  await expect(tool.getByRole('status')).toHaveText('Data rows: 25. Columns: 16.')
  const region = tool.getByRole('region', { name: t.result })
  await region.focus()
  await region.press('ArrowDown')
  await expect.poll(() => region.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(left).toHaveValue('')
  await expect(right).toHaveValue('')
  await expect(left).toBeFocused()
  await expect(downloadButton).toHaveCount(0)
  expect(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('repeat;A')))).toBe(false)

  await page.goto('/')
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(errors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, join, input error, and FAQ`, async ({ page }, info) => {
    const prefix = locale === 'en' ? '' : `/${locale}`
    const dict = messages(locale)
    const t = dict.csvJoin
    const content = dict.tools[id]
    const w = workbench(locale)
    const theme = locale === 'ar' || locale === 'hi' ? 'dark' : 'light'
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto(`${prefix}/`)
    await page.getByTestId('tool-search').fill(content.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()

    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await page.getByRole('button', { name: content.faq[0].question, exact: true }).press('Enter')
    await expect(answer).toBeVisible()

    const tool = page.locator(`[data-tool="${id}"]`)
    const right = tool.getByRole('textbox', { name: t.rightSource })
    const load = tool.getByRole('button', { name: t.load })
    await expect(right).toHaveAttribute('dir', 'ltr')
    await tool.getByRole('button', { name: w.example }).click()
    await load.click()
    await tool.getByRole('combobox', { name: t.leftKey }).selectOption('1')
    await tool.getByRole('combobox', { name: t.mode }).selectOption('full')
    await tool.getByRole('button', { name: t.join }).click()
    await expect(tool.locator('tbody tr')).toHaveCount(5)
    await expect(tool.getByRole('cell', { name: 'Lisbon', exact: true })).toHaveCount(1)
    await expect(tool.getByRole('button', { name: t.download })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    const region = tool.getByRole('region', { name: t.result })
    expect(await region.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true)
    if (['zh', 'fr', 'ar', 'hi'].includes(locale)) {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }

    await right.fill('id,name\nC01,"unclosed')
    await load.click()
    await expect(right).toBeFocused()
    await expect(right).toHaveAttribute('aria-invalid', 'true')
    await expect(right).toHaveAccessibleDescription(`${t.hint} ${t.errors.invalid}`)
    await expect(tool.getByRole('alert')).toHaveText(t.errors.invalid)
    await expect(tool.getByRole('table')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
  })
}
