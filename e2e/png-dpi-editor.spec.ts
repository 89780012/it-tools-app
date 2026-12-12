import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { PNG_EXAMPLE } from '../src/lib/png-chunk-inspector'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'png-dpi-editor'
const path = `/tools/${id}`
const chunk300 = Buffer.from('000000097048597300002e2300002e230178a53f76', 'hex')

function messages(locale: Locale) {
  const read = (group: string) => JSON.parse(readFileSync(new URL(
    `../src/i18n/messages/${group}-additions/${locale}.json`, import.meta.url,
  ), 'utf8'))
  const dictionary = read(id)
  return { content: dictionary.tools[id], labels: dictionary.pngDpiEditor, shared: read('core').workbench }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
}

async function checkNumberOrder(label: Locator, first: string, second: string) {
  expect(await label.evaluate((element, [first, second]) => {
    const text = element.firstChild!
    const left = (value: string) => {
      const offset = text.textContent!.indexOf(value)
      const range = document.createRange()
      range.setStart(text, offset)
      range.setEnd(text, offset + value.length)
      return range.getBoundingClientRect().left
    }
    return left(first) < left(second)
  }, [first, second])).toBe(true)
}

test('navigates by keyboard, edits a real PNG, downloads and reopens it', async ({ page }, info) => {
  const { labels, shared } = messages('en')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const pageErrors: string[] = []
  const apiCalls: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiCalls.push(request.url())
  })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-image')
  await category.press('Enter')
  const preview = category.locator('..').locator('a[href^="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/qr-code-generator')
  await sidebar.getByTestId('sidebar-browse-image').press('Enter')
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(visibleToolsConfig.find(group => group.id === 'image')!.tools.length)
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('png print resolution')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${path}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(preview).toHaveCount(9)

  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const choose = button(labels.choose)
  const target = tool.getByRole('textbox', { name: labels.target })
  const output = tool.getByTestId('updated-density')
  await button(labels.update).press('Enter')
  await expect(choose).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.missing)

  const [picker] = await Promise.all([page.waitForEvent('filechooser'), choose.press('Enter')])
  await picker.setFiles({ name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(PNG_EXAMPLE) })
  await expect(tool.getByText('sample.png', { exact: true })).toBeVisible()
  await expect(tool.getByTestId('original-density')).toHaveText(labels.noDensity)
  await target.fill('300')
  await target.press('Enter')
  await expect(output).toHaveText('Updated to 300 DPI')
  await expect(tool.getByText('Stored density on both axes: 11,811 px/m.')).toBeVisible()
  await expect(tool.getByTestId('print-size')).toHaveText('Estimated print size: 0.01693 × 0.008467 cm.')
  expect((await output.boundingBox())!.x).toBeGreaterThan((await target.boundingBox())!.x)

  const [download] = await Promise.all([page.waitForEvent('download'), button(labels.download).press('Enter')])
  expect(download.suggestedFilename()).toBe('print-resolution.png')
  const saved = readFileSync((await download.path())!)
  expect(saved).toEqual(Buffer.concat([PNG_EXAMPLE.subarray(0, 33), chunk300, PNG_EXAMPLE.subarray(33)]))

  const file = tool.locator('input[type="file"]')
  await file.setInputFiles({ name: 'print-resolution.png', mimeType: 'image/png', buffer: saved })
  await expect(tool.getByTestId('original-density')).toHaveText(/11,811 × 11,811 px\/m/)
  await expect(button(labels.download)).toHaveCount(0)
  await target.fill('120000')
  await target.press('Enter')
  await expect(target).toHaveValue('120000')
  await expect(tool.getByRole('alert')).toHaveText('Enter a whole number from 1 to 12,000.')
  await expect(button(labels.download)).toHaveCount(0)
  await target.fill('600')
  await target.press('Enter')
  await expect(output).toHaveText('Updated to 600 DPI')
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  const corrupt = Buffer.from(saved)
  corrupt[53] ^= 1
  await file.setInputFiles({ name: 'damaged.png', mimeType: 'image/png', buffer: corrupt })
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.crc.replace('{offset}', '33'))
  await expect(choose).toHaveAttribute('aria-invalid', 'true')
  await expect(button(labels.download)).toHaveCount(0)
  await button(shared.clear).press('Enter')
  await expect(choose).toBeFocused()
  await expect(target).toBeEmpty()
  await expect(tool.getByRole('alert')).toHaveCount(0)

  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await page.reload()
    await expect(card).toBeVisible()
  }
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${path}`)
  expect(pageErrors).toEqual([])
  expect(apiCalls).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile search, DPI update, validation and FAQ`, async ({ page }, info) => {
    const { content, labels, shared } = messages(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl || locale === 'de' ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(content.name)
    const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: content.name, exact: true })
    await expect(link).toHaveAttribute('href', prefix + path)
    await link.click()
    await expect(page.locator('main h1')).toHaveText(content.name)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og-image\.png$/)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /\/og-image\.png$/)

    const tool = page.locator(`[data-tool="${id}"]`)
    const button = (name: string) => tool.getByRole('button', { name, exact: true })
    const target = tool.getByRole('textbox', { name: labels.target })
    const output = tool.getByTestId('updated-density')
    const numbers = new Intl.NumberFormat(locale)
    await button(shared.example).click()
    await expect(target).toHaveValue('300')
    await expect(target).toHaveAttribute('dir', 'ltr')
    if (rtl) await target.fill('٣٠٠')
    await button(labels.update).click()
    await expect(output).toHaveText(labels.updated.replace('{dpi}', numbers.format(300)))
    await expect(tool.getByText(labels.stored.replace('{ppm}', numbers.format(11811)), { exact: true })).toBeVisible()
    await expect(button(labels.download)).toBeVisible()
    if (rtl) {
      const sizes = new Intl.NumberFormat(locale, { maximumSignificantDigits: 4 })
      await checkNumberOrder(tool.getByTestId('pixel-dimensions'), numbers.format(2), numbers.format(1))
      await checkNumberOrder(tool.getByTestId('print-size'), sizes.format(200 / 11811), sizes.format(100 / 11811))
    }
    expect((await output.boundingBox())!.y).toBeGreaterThan((await target.boundingBox())!.y)
    await expect(tool).not.toContainText(/pngDpiEditor\.|pngChunkInspector\.|workbench\./)

    const faq = content.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })

    await target.fill('0')
    await expect(output).toHaveCount(0)
    await button(labels.update).click()
    const formatRange = (message: string) => message.replace('{min}', numbers.format(1)).replace('{max}', numbers.format(12000))
    const error = formatRange(labels.errors.dpi)
    await expect(target).toBeFocused()
    await expect(target).toHaveAttribute('aria-invalid', 'true')
    await expect(target).toHaveAccessibleDescription(`${formatRange(labels.dpiHint)} ${error}`)
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(button(labels.download)).toHaveCount(0)
    await checkWidth(page)
    if (rtl) {
      await expect(tool.getByRole('alert')).toBeInViewport({ ratio: 1 })
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), animations: 'disabled' })
    }
  })
}
