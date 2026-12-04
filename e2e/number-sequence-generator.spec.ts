import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'number-sequence-generator'
const routePath = `/tools/${id}`
const sampleText = '003\n005\n007\n009\n011\n013'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.numberSequence, content: messages.tools[id], shared }
}

async function openHome(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

async function checkWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

test('desktop keyboard search, exact CSV output, item limit, export and discovery history', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  const routeChunks: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) routeChunks.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openHome(page, '/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(routeChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('arithmetic progression zero padding')
  await dialog.locator(`a[href="${routePath}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${routePath}$`))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', routePath)
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await expect(sidebar.getByTestId('sidebar-browse-developer')).toBeVisible()
  expect(routeChunks).toHaveLength(1)

  const tool = page.locator(`[data-tool="${id}"]`)
  const start = tool.getByRole('textbox', { name: text.start, exact: true })
  const end = tool.getByRole('textbox', { name: text.end, exact: true })
  const step = tool.getByRole('textbox', { name: text.step, exact: true })
  const padding = tool.getByRole('textbox', { name: text.padding, exact: true })
  const format = tool.getByRole('combobox', { name: text.format })
  const generate = tool.getByRole('button', { name: text.generate, exact: true })
  const output = tool.getByRole('textbox', { name: text.result })
  await generate.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.start)
  await expect(start).toBeFocused()
  await start.press('Tab')
  await expect(end).toBeFocused()
  await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
  await start.press('Enter')
  await expect(output).toHaveValue(sampleText)
  expect((await output.boundingBox())!.x).toBeGreaterThan((await format.boundingBox())!.x + (await format.boundingBox())!.width)

  await start.fill('1')
  await end.fill('10001')
  await step.fill('1')
  await expect(output).toHaveCount(0)
  await generate.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.limit)
  await expect(step).toBeFocused()
  await expect(step).toHaveAccessibleDescription(`${text.hint} ${text.errors.limit}`)
  await end.fill('10000')
  await generate.press('Enter')
  await expect(tool.getByText('Numbers generated: 10,000', { exact: true })).toBeVisible()
  expect(await output.inputValue()).toMatch(/^001\n002\n.*\n9999\n10000$/s)

  await start.fill('999999999999999999999999999999')
  await end.fill('999999999999999999999999999996')
  await step.fill('2')
  await padding.fill('')
  await format.selectOption('csv')
  await expect(format.locator('option:checked')).toHaveText(text.csv)
  await generate.press('Enter')
  const csv = '999999999999999999999999999999,999999999999999999999999999997'
  await expect(output).toHaveValue(csv)
  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(csv)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const download = await pending
  expect(download.suggestedFilename()).toBe('number-sequence.csv')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(csv)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    const color = theme.toLowerCase()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${color}\\b`))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${color}.png`), fullPage: true, animations: 'disabled' })
  }

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`mobile ${locale} localized discovery, generation, validation and FAQ`, async ({ page }, info) => {
    const { text, content, shared } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const theme = locale === 'ar' || locale === 'hi' ? 'dark' : 'light'
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await openHome(page, prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${routePath}$`))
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
    const start = tool.getByRole('textbox', { name: text.start, exact: true })
    const end = tool.getByRole('textbox', { name: text.end, exact: true })
    const step = tool.getByRole('textbox', { name: text.step, exact: true })
    const padding = tool.getByRole('textbox', { name: text.padding, exact: true })
    const output = tool.getByRole('textbox', { name: text.result })
    const format = tool.getByRole('combobox', { name: text.format })
    const generate = tool.getByRole('button', { name: text.generate, exact: true })
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await expect(start).toHaveValue('3')
    await expect(format.locator('option:checked')).toHaveText(text.lines)
    await generate.click()
    await expect(output).toHaveValue(sampleText)
    const count = await page.evaluate(locale => new Intl.NumberFormat(locale).format(6), locale)
    await expect(tool.getByText(text.count.replace('{count}', count), { exact: true })).toBeVisible()
    expect((await output.boundingBox())!.y).toBeGreaterThan((await format.boundingBox())!.y + (await format.boundingBox())!.height)
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(end).toHaveAttribute('dir', 'ltr')
    await expect(end).toHaveCSS('unicode-bidi', 'bidi-override')
    await checkWidth(page)

    if (locale === 'ar') {
      expect((await step.boundingBox())!.y).toBe((await padding.boundingBox())!.y)
      await start.fill('٤')
      await end.fill('−٥')
      await step.fill('٢')
      await format.selectOption('csv')
      await generate.click()
      const descending = '004,002,000,-002,-004'
      await expect(output).toHaveValue(descending)
      await tool.getByRole('button', { name: shared.copy, exact: true }).click()
      await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(descending)
    }
    if (locale === 'ar' || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }

    await step.fill('0')
    await expect(output).toHaveCount(0)
    await generate.click()
    await expect(tool.getByRole('alert')).toHaveText(text.errors.step)
    await expect(step).toBeFocused()
    await expect(step).toHaveAttribute('aria-invalid', 'true')
    await checkWidth(page)
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    await expect(start).toHaveValue('')
    await expect(end).toHaveValue('')
    await expect(step).toHaveValue('1')
    await expect(padding).toHaveValue('')
    await expect(format).toHaveValue('lines')
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(tool.getByText(text.emptyResult, { exact: true })).toBeVisible()
  })
}
