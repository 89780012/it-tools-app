import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'smpte-timecode-converter'
const route = `/tools/${id}`

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.smpteTimecode, content: messages.tools[id], shared }
}

async function openHome(page: Page, path: string) {
  await page.goto(path)
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

async function checkPageWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

test('desktop keyboard search, conversion in both directions, export, and saved tools', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
  const errors: string[] = []
  const apiRequests: string[] = []
  const routeChunks: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/')) apiRequests.push(path)
    if (/^\/assets\/page-[\w-]+\.js$/.test(path)) routeChunks.push(path)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await openHome(page, '/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(routeChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('a[href^="/tools/"]')).toHaveCount(15)
  await dialog.getByRole('textbox').fill('ntsc drop frame')
  await dialog.locator(`a[href="${route}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${route}$`))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(sidebar.getByTestId('sidebar-browse-image')).toBeVisible()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)

  const tool = page.locator(`[data-tool="${id}"]`)
  const direction = tool.getByRole('combobox', { name: text.direction })
  const rate = tool.getByRole('combobox', { name: text.rate })
  const timecode = tool.getByRole('textbox', { name: text.timecode, exact: true })
  const input = tool.locator('input')
  const output = tool.getByTestId('tool-output')
  await direction.press('Tab')
  await expect(rate).toBeFocused()
  await rate.press('Tab')
  await expect(timecode).toBeFocused()
  await timecode.fill('00:10:00;00')
  await timecode.press('Enter')
  await expect(output).toHaveValue('17982')
  expect(routeChunks).toHaveLength(1)
  const inputBox = (await input.boundingBox())!
  expect((await output.boundingBox())!.x).toBeGreaterThan(inputBox.x + inputBox.width)
  expect((await rate.boundingBox())!.x).toBeGreaterThan((await direction.boundingBox())!.x)

  await direction.selectOption('toTimecode')
  await rate.selectOption('59.94-df')
  await expect(output).toHaveCount(0)
  await expect(input).toHaveAccessibleName(text.index)
  await expect(input).toHaveAccessibleDescription(text.indexHint.replace('{max}', '5178815'))
  await input.fill('35964')
  await input.press('Enter')
  await expect(output).toHaveValue('00:10:00;00')
  const download = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const file = await download
  expect(file.suggestedFilename()).toBe(`${id}.txt`)
  expect(readFileSync((await file.path())!, 'utf8')).toBe('00:10:00;00')
  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('00:10:00;00')

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkPageWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  await page.setViewportSize({ width: 1024, height: 900 })
  expect((await rate.boundingBox())!.y).toBeGreaterThan((await direction.boundingBox())!.y)
  await checkPageWidth(page)
  await page.screenshot({ path: info.outputPath('desktop-1024-dark.png'), animations: 'disabled' })
  await page.setViewportSize({ width: 1440, height: 900 })

  await input.fill('5178815')
  await input.press('Enter')
  await expect(output).toHaveValue('23:59:59;59')
  await input.fill('5178816')
  await tool.getByRole('button', { name: text.convert, exact: true }).click()
  await expect(tool.getByRole('alert')).toHaveText(text.errors.indexRange.replace('{max}', '5178815'))
  await expect(input).toBeFocused()
  await expect(output).toHaveCount(0)
  await tool.getByRole('button', { name: shared.clear, exact: true }).press('Enter')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await expect(rate).toHaveValue('59.94-df')
  await expect(direction).toHaveValue('toTimecode')
  await expect(tool.getByRole('alert')).toHaveCount(0)

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
    await page.reload()
    await page.getByTestId(`view-${view}`).click()
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  expect(errors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, translated conversion and error, keyboard FAQ`, async ({ page }, info) => {
    const { text, content, shared } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await openHome(page, prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    const link = page.getByTestId(`tool-card-${id}`).locator(`a[href="${prefix}${route}"]`)
    await expect(link).toHaveText(content.name)
    await link.press('Enter')
    await expect(page).toHaveURL(new RegExp(`${prefix}${route}$`))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)

    const tool = page.locator(`[data-tool="${id}"]`)
    const input = tool.getByRole('textbox', { name: text.timecode, exact: true })
    const output = tool.getByRole('textbox', { name: text.index, exact: true })
    const convert = tool.getByRole('button', { name: text.convert, exact: true })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('00:01:00;02')
    await expect(output).toHaveValue('1800')
    await expect(output).toHaveAttribute('dir', 'ltr')
    if (rtl) await expect(input).toHaveCSS('unicode-bidi', 'bidi-override')
    const inputBox = (await input.boundingBox())!
    expect((await output.boundingBox())!.y).toBeGreaterThan(inputBox.y + inputBox.height)
    await checkPageWidth(page)
    if (rtl || locale === 'zh' || locale === 'hi') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-success.png`), fullPage: true, animations: 'disabled' })
    }

    await input.fill(rtl ? '٠٠:٠١:٠٠;٠١' : '00:01:00;01')
    await expect(output).toHaveCount(0)
    await convert.press('Enter')
    await expect(tool.getByRole('alert')).toHaveText(text.errors.skippedLabel)
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAccessibleDescription(`HH:MM:SS;FF · ${text.timecodeHint.replace('{max}', '29')} ${text.errors.skippedLabel}`)
    expect(await page.getByRole('main').innerText()).not.toMatch(/smpteTimecode\.|tools\.smpte-timecode-converter\.|workbench\.|seo\./)

    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    if (rtl) {
      await page.screenshot({ path: info.outputPath('ar-mobile-error-and-faq.png'), fullPage: true, animations: 'disabled' })
    }

    await input.fill(rtl ? '٠٠:٠١:٠٠:٠١' : '00:01:00:01')
    await tool.getByRole('combobox', { name: text.rate }).selectOption('29.97-ndf')
    await input.press('Enter')
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(output).toHaveValue('1801')
    await checkPageWidth(page)
  })
}
