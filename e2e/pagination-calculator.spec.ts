import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'pagination-calculator'
const route = `/tools/${id}`
const example = { totalRecords: 103, page: 5, pageCount: 5, limit: 25, offset: 100, firstRecord: 101, lastRecord: 103 }
const exampleJson = JSON.stringify(example, null, 2)

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.paginationCalculator, content: messages.tools[id], shared }
}

async function openHome(page: Page, path: string) {
  await page.goto(path)
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

async function checkWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

test('desktop keyboard search, empty datasets, validation, export and discovery history', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
  const errors: string[] = []
  const apiRequests: string[] = []
  const routeChunks: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) routeChunks.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await openHome(page, '/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(routeChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('skip take limit offset')
  await search.locator(`a[href="${route}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${route}$`))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await expect(sidebar.getByTestId('sidebar-browse-developer')).toBeVisible()

  const tool = page.locator(`[data-tool="${id}"]`)
  const total = tool.getByRole('textbox', { name: text.total, exact: true })
  const size = tool.getByRole('textbox', { name: text.size, exact: true })
  const pageNumber = tool.getByRole('textbox', { name: text.page, exact: true })
  const calculate = tool.getByRole('button', { name: text.calculate, exact: true })
  const output = tool.getByRole('textbox', { name: text.report, exact: true })
  await calculate.press('Enter')
  await expect(total).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(text.errors.total)
  await expect(total).toHaveAccessibleDescription(`${text.hint} ${text.errors.total}`)
  await total.press('Tab')
  await expect(size).toBeFocused()
  await size.press('Tab')
  await expect(pageNumber).toBeFocused()
  await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
  await pageNumber.press('Enter')
  await expect(output).toHaveValue(exampleJson)
  expect(routeChunks).toHaveLength(1)
  const inputBox = (await total.boundingBox())!
  expect((await output.boundingBox())!.x).toBeGreaterThan(inputBox.x + inputBox.width)
  await checkWidth(page)

  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exampleJson)
  const downloaded = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const file = await downloaded
  expect(file.suggestedFilename()).toBe('pagination.json')
  expect(JSON.parse(readFileSync((await file.path())!, 'utf8'))).toEqual(example)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  await total.fill('0')
  await expect(output).toHaveCount(0)
  await calculate.click()
  await expect(pageNumber).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(text.errors.outOfRange.replace('{lastPage}', '1'))
  await pageNumber.fill('1')
  await pageNumber.press('Enter')
  await expect(output).toBeVisible()
  expect(JSON.parse(await output.inputValue())).toEqual({
    totalRecords: 0, page: 1, pageCount: 0, limit: 25, offset: 0, firstRecord: null, lastRecord: null,
  })
  await expect(tool.getByText(text.noRecords, { exact: true })).toBeVisible()

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(errors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`mobile ${locale} localized search, pagination, validation and FAQ`, async ({ page }, info) => {
    const { text, content, shared } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const theme = locale === 'ar' ? 'dark' : 'light'
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await openHome(page, prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${route}$`))
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(html).toHaveClass(new RegExp(`\\b${theme}\\b`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    await question.press('Enter')
    await expect(answer).toBeVisible()

    const tool = page.locator(`[data-tool="${id}"]`)
    const total = tool.getByRole('textbox', { name: text.total, exact: true })
    const size = tool.getByRole('textbox', { name: text.size, exact: true })
    const pageNumber = tool.getByRole('textbox', { name: text.page, exact: true })
    const calculate = tool.getByRole('button', { name: text.calculate, exact: true })
    const output = tool.getByRole('textbox', { name: text.report, exact: true })
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await expect(total).toHaveValue('103')
    if (locale === 'ar') {
      await total.fill('١٠٣')
      await size.fill('٢٥')
      await pageNumber.fill('٥')
    }
    await calculate.click()
    await expect(output).toHaveValue(exampleJson)
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(pageNumber).toHaveAttribute('dir', 'ltr')
    const range = await page.evaluate(locale => {
      const number = new Intl.NumberFormat(locale)
      return `${number.format(101)}–${number.format(103)}`
    }, locale)
    await expect(tool.getByText(range, { exact: true })).toBeVisible()
    const inputBox = (await calculate.boundingBox())!
    expect((await output.boundingBox())!.y).toBeGreaterThan(inputBox.y + inputBox.height)
    await checkWidth(page)

    if (locale === 'ar') {
      expect((await output.boundingBox())!.width).toBe((await total.boundingBox())!.width)
      await tool.getByRole('button', { name: shared.copy, exact: true }).click()
      await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exampleJson)
    }
    if (locale === 'ar' || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }

    await size.fill('0')
    await expect(output).toHaveCount(0)
    await calculate.click()
    await expect(tool.getByRole('alert')).toHaveText(text.errors.size)
    await expect(size).toBeFocused()
    await expect(size).toHaveAttribute('aria-invalid', 'true')
    await checkWidth(page)
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    await expect(total).toHaveValue('')
    await expect(size).toHaveValue('')
    await expect(pageNumber).toHaveValue('')
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(tool.getByText(text.emptyResult, { exact: true })).toBeVisible()
  })
}
