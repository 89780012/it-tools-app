import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { wordFrequencyInputLimit } from '../src/lib/word-frequency-counter'

const id = 'word-frequency-counter'
const path = '/tools/' + id

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync('src/i18n/messages/' + id + '-additions/' + locale + '.json', 'utf8'))
  const { workbench } = JSON.parse(readFileSync('src/i18n/messages/core-additions/' + locale + '.json', 'utf8'))
  return { labels: messages.wordFrequency, content: messages.tools[id], workbench }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('desktop category, global search, case matching, export and saved views', async ({ page }, info) => {
  const { labels, workbench } = messagesFor('en')
  const errors: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-text').press('Enter')
  await sidebar.getByTestId('sidebar-browse-text').press('Enter')
  await expect(page.getByTestId('category-text')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId('tool-card-' + id)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('word frequency counter')
  await page.keyboard.press('ArrowDown')
  await expect(search.getByRole('link', { name: /Word Frequency Counter/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)

  const tool = page.locator('[data-tool="' + id + '"]')
  const input = tool.getByRole('textbox', { name: labels.text, exact: true })
  const count = tool.getByRole('button', { name: labels.count, exact: true })
  const matchCase = tool.getByRole('checkbox', { name: labels.matchCase, exact: true })
  const output = tool.getByRole('textbox', { name: labels.output, exact: true })
  await count.press('Enter')
  await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.empty)
  const longInput = 'x'.repeat(wordFrequencyInputLimit + 1)
  await input.fill(longInput)
  await count.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.tooLong.replace('{limit}', '30,000'))
  await expect(input).toHaveValue(longInput)
  await expect(output).toHaveCount(0)

  const otherWords = ['alpha', 'beta', 'gamma', 'delta', 'echo', 'fig', 'gold', 'hazel', 'iris', 'juniper']
  await input.fill('RFC RFC rfc Café Cafe\u0301 42 ' + otherWords.join(' '))
  await count.press('Enter')
  await expect(tool.getByText('Total words: 15 · Distinct words: 12', { exact: true })).toBeVisible()
  await expect(tool.getByRole('table').getByRole('row')).toHaveCount(11)
  await expect(tool.getByRole('cell', { name: 'rfc', exact: true })).toBeVisible()
  await expect(tool.getByRole('cell', { name: 'juniper', exact: true })).toHaveCount(0)
  await matchCase.press('Space')
  await expect(output).toHaveCount(0)
  await count.press('Enter')
  await expect(tool.getByRole('cell', { name: 'RFC', exact: true })).toBeVisible()
  const report = await output.inputValue()
  expect(JSON.parse(report)).toEqual({
    locale: 'en', matchCase: true, total: 15, unique: 13,
    words: [
      { word: 'RFC', count: 2 }, { word: 'Café', count: 2 }, { word: 'rfc', count: 1 },
      ...otherWords.map(word => ({ word, count: 1 })),
    ],
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const downloading = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).press('Enter')
  const download = await downloading
  expect(download.suggestedFilename()).toBe('word-frequency.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)

  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(input).toHaveValue(labels.example)
  await expect(tool.getByText(workbench.copied, { exact: true })).toHaveCount(0)
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp('\\b' + theme.toLowerCase() + '\\b'))
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath('desktop-' + theme.toLowerCase() + '.png'), animations: 'disabled' })
  }

  await tool.getByRole('button', { name: workbench.clear, exact: true }).press('Enter')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await expect(matchCase).not.toBeChecked()
  await expect(output).toHaveCount(0)
  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId('view-' + view).click()
    await expect(card).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('view-' + view)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(card.locator('a[href="/zh' + path + '"]')).toBeVisible()
  expect(apiRequests).toEqual([])
  expect(errors).toEqual([])
})

for (const locale of locales) {
  test(locale + ' mobile discovery, local word count, validation and FAQ', async ({ page }, info) => {
    const { labels, content, workbench } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    const origin = 'https://www.toolkitpub.com'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(content.name)
    const link = page.getByTestId('tool-card-' + id).getByRole('link', { name: content.name, exact: true })
    await expect(link).toHaveAttribute('href', prefix + path)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + path)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + prefix + path)
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(locales.length)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', origin + '/og-image.png')

    const tool = page.locator('[data-tool="' + id + '"]')
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    const input = tool.getByRole('textbox', { name: labels.text, exact: true })
    const output = tool.getByRole('textbox', { name: labels.output, exact: true })
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(input).toHaveValue(labels.example)
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('dir', 'auto')
    await expect(output).toHaveAttribute('dir', 'ltr')
    const report = JSON.parse(await output.inputValue())
    expect(report.locale).toBe(locale)
    expect(report.total).toBeGreaterThan(report.unique)
    await expect(tool.getByRole('table')).toBeVisible()
    await checkWidth(page)
    if (locale === 'zh' || rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(locale + '-mobile-success.png'), fullPage: true, animations: 'disabled' })
    }

    await input.fill('42.50 🐈 !')
    await expect(output).toHaveCount(0)
    await tool.getByRole('button', { name: labels.count, exact: true }).click()
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByRole('alert')).toHaveText(labels.errors.noWords)
    const hint = labels.hint.replace('{limit}', new Intl.NumberFormat(locale).format(wordFrequencyInputLimit))
    await expect(input).toHaveAccessibleDescription(hint + ' ' + labels.errors.noWords)
    const faq = content.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    expect(await page.getByRole('main').innerText()).not.toMatch(/wordFrequency\.|tools\.word-frequency-counter\.|workbench\.|seo\./)
    await checkWidth(page)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }
  })
}
