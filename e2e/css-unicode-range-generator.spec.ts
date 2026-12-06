import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'css-unicode-range-generator'
const route = '/tools/' + id
const exampleOutput = 'unicode-range: U+20, U+41-5A, U+61, U+66, U+E0-EF, U+4E16, U+754C, U+1F600;'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync('src/i18n/messages/' + id + '-additions/' + locale + '.json', 'utf8'))
  const shared = JSON.parse(readFileSync('src/i18n/messages/core-additions/' + locale + '.json', 'utf8')).workbench
  return { text: messages.cssUnicodeRangeGenerator, content: messages.tools[id], shared }
}

async function closeNoticeboard(page: Page) {
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

async function checkPageWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

test('desktop keyboard discovery, native CSS parsing, exports, themes and saved tools', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  const pageChunks: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/')) apiRequests.push(path)
    if (/^\/assets\/page-[\w-]+\.js$/.test(path)) pageChunks.push(path)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto('/')
  await closeNoticeboard(page)
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId('favorite-' + id).click()
  expect(pageChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('a[href^="/tools/"]')).toHaveCount(15)
  await dialog.getByRole('textbox').fill('font subsetting')
  await dialog.locator('a[href="' + route + '"]').press('Enter')
  await expect(page).toHaveURL(new RegExp(route + '$'))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(sidebar.getByTestId('sidebar-browse-frontend')).toBeVisible()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)

  const tool = page.locator('[data-tool="' + id + '"]')
  const sample = tool.getByRole('textbox', { name: text.sample, exact: true })
  const ranges = tool.getByRole('textbox', { name: text.ranges, exact: true })
  const output = tool.getByRole('textbox', { name: text.output, exact: true })
  const ignoreWhitespace = tool.getByRole('checkbox', { name: text.ignoreWhitespace, exact: true })
  const generate = tool.getByRole('button', { name: text.generate, exact: true })
  await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
  await expect(sample).toBeFocused()
  await sample.press('Tab')
  await expect(ranges).toBeFocused()
  await ranges.press('Tab')
  await expect(ignoreWhitespace).toBeFocused()
  await ignoreWhitespace.press('Tab')
  await expect(generate).toBeFocused()
  await generate.press('Enter')
  await expect(output).toHaveValue(exampleOutput)
  expect(pageChunks).toHaveLength(1)
  const inputBox = (await sample.boundingBox())!
  expect((await output.boundingBox())!.x).toBeGreaterThan(inputBox.x + inputBox.width)

  await ignoreWhitespace.press('Space')
  await expect(output).toHaveCount(0)
  await generate.press('Enter')
  const expected = exampleOutput.replace('U+20, ', '')
  await expect(output).toHaveValue(expected)
  await expect(tool.getByText('Code points: 47 · Ranges: 7', { exact: true })).toBeVisible()
  const download = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const saved = await download
  expect(saved.suggestedFilename()).toBe('unicode-range.txt')
  const declaration = readFileSync((await saved.path())!, 'utf8')
  expect(declaration).toBe(expected)
  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(declaration)
  const cssValue = await page.evaluate(css => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync('@font-face { font-family: Test; ' + css + ' }')
    return (sheet.cssRules[0] as CSSFontFaceRule).style.getPropertyValue('unicode-range')
  }, declaration)
  expect(cssValue.toUpperCase()).toContain('U+1F600')
  expect(cssValue.split(',')).toHaveLength(7)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp('\\b' + theme.toLowerCase() + '\\b'))
    await checkPageWidth(page)
    await page.screenshot({ path: info.outputPath('desktop-' + theme.toLowerCase() + '.png'), fullPage: true, animations: 'disabled' })
  }

  await tool.getByRole('button', { name: shared.clear, exact: true }).press('Enter')
  await expect(sample).toHaveValue('')
  await expect(ranges).toHaveValue('')
  await expect(ignoreWhitespace).not.toBeChecked()
  await expect(output).toHaveCount(0)
  await expect(sample).toBeFocused()
  await generate.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.empty)
  await expect(sample).toHaveAccessibleDescription(text.sampleHint + ' ' + text.errors.empty)

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId('view-' + view).click()
    await expect(page.getByTestId('tool-card-' + id)).toBeVisible()
  }
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(locale + ' mobile discovery, localized result, validation and keyboard FAQ', async ({ page }, info) => {
    const { text, content, shared } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await closeNoticeboard(page)
    await page.getByTestId('tool-search').fill(content.name)
    const link = page.getByTestId('tool-card-' + id).locator('a[href="' + prefix + route + '"]')
    await expect(link).toContainText(content.name)
    await link.press('Enter')
    await expect(page).toHaveURL(new RegExp(prefix + route + '$'))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)

    const tool = page.locator('[data-tool="' + id + '"]')
    const sample = tool.getByRole('textbox', { name: text.sample, exact: true })
    const ranges = tool.getByRole('textbox', { name: text.ranges, exact: true })
    const output = tool.getByRole('textbox', { name: text.output, exact: true })
    const generate = tool.getByRole('button', { name: text.generate, exact: true })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
    await expect(sample).toHaveValue('Café 世界😀')
    await expect(ranges).toHaveValue('U+0041-005A, U+00E?')
    await generate.press('Enter')
    await expect(output).toHaveValue(exampleOutput)
    const number = new Intl.NumberFormat(locale)
    await expect(tool.getByText(text.summary.replace('{count}', number.format(48)).replace('{ranges}', number.format(8)),
      { exact: true })).toBeVisible()
    await expect(sample).toHaveAttribute('dir', 'auto')
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(ranges).toHaveAttribute('dir', 'ltr')
    const inputBox = (await ranges.boundingBox())!
    expect((await output.boundingBox())!.y).toBeGreaterThan(inputBox.y + inputBox.height)
    await checkPageWidth(page)

    if (rtl || locale === 'zh') {
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(locale + '-mobile-success.png'), fullPage: true, animations: 'disabled' })
    }
    await ranges.fill('U+20, U+110000')
    await expect(output).toHaveCount(0)
    await generate.press('Enter')
    const error = text.errors.invalidRange.replace('{item}', number.format(2))
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(ranges).toBeFocused()
    await expect(ranges).toHaveAttribute('aria-invalid', 'true')
    await expect(ranges).toHaveAccessibleDescription(text.rangesHint + ' ' + error)
    expect(await page.getByRole('main').innerText()).not.toMatch(/cssUnicodeRangeGenerator\.|tools\.css-unicode-range-generator\.|workbench\.|seo\./)
    await checkPageWidth(page)
    if (rtl) {
      const dock = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      const textFits = await tool.getByRole('alert').evaluate((alert, cat) => {
        const text = document.createRange()
        text.selectNodeContents(alert)
        return Array.from(text.getClientRects()).every(line => (
          line.bottom <= cat.y || line.top >= cat.y + cat.height ||
          line.right <= cat.x || line.left >= cat.x + cat.width
        ))
      }, dock)
      expect(textFits).toBe(true)
    }

    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    if (rtl) {
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-and-faq.png'), fullPage: true, animations: 'disabled' })
    }
  })
}
