import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'linear-regression-calculator'
const route = `/tools/${id}`
const exampleInput = '1, 2\n2, 4\n3, 3\n4, 6\n5, 5'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.linearRegression, content: messages.tools[id], shared }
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

test('desktop keyboard discovery, model export, constant series and saved tools', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  const toolChunks: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/')) apiRequests.push(path)
    if (/^\/assets\/page-[\w-]+\.js$/.test(path)) toolChunks.push(path)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await openHome(page, '/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(toolChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await expect(search.locator('a[href^="/tools/"]')).toHaveCount(15)
  await search.getByRole('textbox').fill('ols least squares residual')
  await search.locator(`a[href="${route}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${route}$`))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await expect(sidebar.getByTestId('sidebar-browse-developer')).toBeVisible()

  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByRole('textbox', { name: text.coordinates, exact: true })
  const submit = tool.getByRole('button', { name: text.calculate, exact: true })
  const output = tool.getByRole('textbox', { name: text.report, exact: true })
  const chart = tool.getByRole('img', { name: text.chart, exact: true })
  await submit.press('Enter')
  await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(text.errors.tooFew)
  await expect(input).toHaveAccessibleDescription(`${text.hint} ${text.errors.tooFew}`)
  await input.press('Tab')
  await expect(submit).toBeFocused()
  await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
  await expect(input).toHaveValue(exampleInput)
  await submit.press('Enter')
  await expect(output).toBeVisible()
  expect(toolChunks).toHaveLength(1)
  const inputBox = (await input.boundingBox())!
  expect((await output.boundingBox())!.x).toBeGreaterThan(inputBox.x + inputBox.width)
  const reportText = await output.inputValue()
  const report = JSON.parse(reportText)
  expect(report).toMatchObject({ pointCount: 5, slope: 0.8, rSquared: 0.64 })
  expect(report.intercept).toBeCloseTo(1.6, 12)
  expect(report.observations[2]).toEqual({ line: 3, x: 3, y: 3, fittedY: 4, residual: -1 })

  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(reportText)
  const download = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const file = await download
  expect(file.suggestedFilename()).toBe('linear-regression.json')
  expect(readFileSync((await file.path())!, 'utf8')).toBe(reportText)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    const pointColor = theme === 'Light' ? [67, 56, 202] : [165, 180, 252]
    await expect.poll(() => chart.evaluate((element: HTMLCanvasElement, rgb) => {
      const pixels = element.getContext('2d')!.getImageData(0, 0, element.width, element.height).data
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === rgb[0] && pixels[i + 1] === rgb[1] && pixels[i + 2] === rgb[2] && pixels[i + 3] === 255) return true
      }
      return false
    }, pointColor)).toBe(true)
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  await input.fill('1 5\n1 6')
  await expect(output).toHaveCount(0)
  await submit.click()
  await expect(tool.getByRole('alert')).toHaveText(text.errors.constantX)
  await input.fill('1 5\n2 5')
  await submit.click()
  await expect(tool.getByText(text.undefined, { exact: true })).toBeVisible()
  expect(JSON.parse(await output.inputValue())).toMatchObject({ slope: 0, intercept: 5, rSquared: null })

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`mobile ${locale} localized discovery, regression, errors and FAQ`, async ({ page }, info) => {
    const { text, content, shared } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const theme = locale === 'ar' ? 'dark' : 'light'
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme })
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
    await expect(answer).toBeAttached()
    await expect(answer).toBeHidden()
    await page.getByRole('button', { name: content.faq[0].question, exact: true }).press('Enter')
    await expect(answer).toBeVisible()

    const tool = page.locator(`[data-tool="${id}"]`)
    const input = tool.getByRole('textbox', { name: text.coordinates, exact: true })
    const submit = tool.getByRole('button', { name: text.calculate, exact: true })
    const output = tool.getByRole('textbox', { name: text.report, exact: true })
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await expect(input).toHaveValue(exampleInput)
    if (locale === 'ar') await input.fill('١، ٢\n٢، ٤\n٣، ٣\n٤، ٦\n٥، ٥')
    if (locale === 'hi') await input.fill('१, २\n२, ४\n३, ३\n४, ६\n५, ५')
    await submit.click()
    const chart = tool.getByRole('img', { name: text.chart, exact: true })
    await expect(chart).toBeVisible()
    await expect(output).toBeVisible()
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(input).toHaveAttribute('dir', 'ltr')
    expect(JSON.parse(await output.inputValue())).toMatchObject({ pointCount: 5, slope: 0.8, rSquared: 0.64 })
    const inputBox = (await input.boundingBox())!
    const outputBox = (await output.boundingBox())!
    const chartBox = (await chart.boundingBox())!
    const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
    expect(chartBox.x + chartBox.width).toBeLessThanOrEqual((await cat.boundingBox())!.x)
    expect(outputBox.width).toBeCloseTo(inputBox.width)
    expect(outputBox.y).toBeGreaterThan(inputBox.y + inputBox.height)
    await checkWidth(page)
    if (locale === 'ar') {
      await tool.getByRole('button', { name: shared.copy, exact: true }).click()
      await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await output.inputValue())
    }
    if (locale === 'ar' || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }

    await input.fill('1 2\n\n3, broken')
    await expect(output).toHaveCount(0)
    await submit.click()
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    const line = new Intl.NumberFormat(locale).format(3)
    await expect(tool.getByRole('alert')).toHaveText(text.errors.number.replace('{line}', line))
    await checkWidth(page)
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    await expect(input).toHaveValue('')
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(tool.getByText(text.emptyResult, { exact: true })).toBeVisible()
  })
}
