import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'spreadsheet-column-converter'
const path = `/tools/${id}`
const exampleOutput = '1\nAA\n26:28\nZZ:AAB\n16384'

function readMessages(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.spreadsheetColumns, content: messages.tools[id], shared }
}

async function dismissNoticeboard(page: Page) {
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

test('desktop keyboard search, conversion, export, and saved navigation', async ({ page }, info) => {
  const { text, shared } = readMessages('en')
  const pageErrors: string[] = []
  const toolChunks: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) toolChunks.push(pathname)
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await dismissNoticeboard(page)
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(toolChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Excel XFD')
  await dialog.locator(`a[href="${path}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  expect(toolChunks).toHaveLength(1)
  await expect(page.locator('main a[href="/tools/csv-table-editor"]')).toBeVisible()
  await expect(page.locator('main a[href="/tools/csv-pivot-table"]')).toBeVisible()

  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByRole('textbox', { name: text.source, exact: true })
  const output = tool.getByRole('textbox', { name: text.output, exact: true })
  const convert = tool.getByRole('button', { name: text.convert, exact: true })
  const copy = tool.getByRole('button', { name: shared.copy, exact: true })
  const downloadButton = tool.getByRole('button', { name: shared.download, exact: true })
  await expect(copy).toBeDisabled()
  await expect(downloadButton).toBeDisabled()
  await convert.press('Enter')
  await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(text.errors.empty)
  await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
  await convert.press('Enter')
  await expect(output).toHaveValue(exampleOutput)
  await expect(tool.getByText(text.summary.replace('{count}', '5'), { exact: true })).toBeVisible()
  expect((await output.boundingBox())!.x).toBeGreaterThan((await input.boundingBox())!.x)

  await copy.press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exampleOutput)
  const pending = page.waitForEvent('download')
  await downloadButton.click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('spreadsheet-columns.txt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(exampleOutput)

  await input.fill([...Array<string>(999).fill('A'), 'XFD'].join('\n'))
  await convert.press('Enter')
  await expect(output).toHaveValue([...Array<string>(999).fill('1'), '16384'].join('\n'))
  expect(await output.evaluate(element => element.clientHeight <= 300 && element.scrollHeight > element.clientHeight)).toBe(true)
  await output.press('Control+End')
  await expect.poll(() => output.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  await expect(copy).toBeInViewport()

  await input.fill('16384\nA:XFD\nZZ:AAA')
  await expect(output).toHaveValue('')
  await convert.press('Enter')
  await expect(output).toHaveValue('XFD\n1:16384\n702:703')
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  await input.fill('A\n\nXFE')
  await convert.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.bounds.replace('{line}', '3'))
  await expect(downloadButton).toBeDisabled()
  await expect(output).toHaveValue('')
  await tool.getByRole('button', { name: shared.clear, exact: true }).press('Enter')
  await expect(input).toHaveValue('')
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, conversion, localized error, and FAQ`, async ({ page }, info) => {
    const prefix = locale === 'en' ? '' : `/${locale}`
    const { text, content, shared } = readMessages(locale)
    const theme = locale === 'ar' || locale === 'hi' ? 'dark' : 'light'
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await dismissNoticeboard(page)
    if (locale === 'en' || locale === 'ar') {
      const scripts = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter((entry): entry is PerformanceResourceTiming => entry instanceof PerformanceResourceTiming)
        .filter(entry => new URL(entry.name).pathname.startsWith('/assets/') && entry.name.endsWith('.js'))
        .map(entry => ({ name: new URL(entry.name).pathname, encodedBytes: entry.encodedBodySize })))
      await info.attach(`${locale}-homepage-scripts`, { body: JSON.stringify(scripts), contentType: 'application/json' })
    }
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
    const input = tool.getByRole('textbox', { name: text.source, exact: true })
    const output = tool.getByRole('textbox', { name: text.output, exact: true })
    const convert = tool.getByRole('button', { name: text.convert, exact: true })
    await expect(input).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveAttribute('dir', 'ltr')
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await convert.click()
    await expect(output).toHaveValue(exampleOutput)
    await expect(tool.getByText(text.summary.replace('{count}', '5'), { exact: true })).toBeVisible()
    expect((await output.boundingBox())!.y).toBeGreaterThan((await input.boundingBox())!.y + (await input.boundingBox())!.height)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }

    await input.fill('A\n\nA:2')
    await convert.click()
    const error = text.errors.format.replace('{line}', '3')
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(input).toHaveAccessibleDescription(`${text.hint} ${error}`)
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(output).toHaveValue('')
    await expect(tool.getByRole('button', { name: shared.copy, exact: true })).toBeDisabled()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
    }

    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    await expect(input).toHaveValue('')
    await expect(tool.getByRole('alert')).toHaveCount(0)
  })
}
