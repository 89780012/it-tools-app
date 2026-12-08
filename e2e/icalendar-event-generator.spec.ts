import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'icalendar-event-generator'
const route = '/tools/' + id

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync('src/i18n/messages/' + id + '-additions/' + locale + '.json', 'utf8'))
  const { workbench } = JSON.parse(readFileSync('src/i18n/messages/core-additions/' + locale + '.json', 'utf8'))
  return { text: messages.calendarEvent, content: messages.tools[id], workbench }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('desktop category, keyboard search, UTC export, themes and saved views', async ({ page }, info) => {
  const { text, workbench } = messagesFor('en')
  const errors: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/')) apiRequests.push(path)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-time').press('Enter')
  await sidebar.getByTestId('sidebar-browse-time').press('Enter')
  await expect(page.getByTestId('category-time')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId('tool-card-' + id)
  await expect(card.getByRole('link')).toBeVisible()
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('iCalendar event generator')
  await page.keyboard.press('ArrowDown')
  await expect(search.locator('a[href="' + route + '"]')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === route)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

  const tool = page.locator('[data-tool="' + id + '"]')
  const title = tool.getByLabel(text.textLabel.title, { exact: true })
  const start = tool.locator('input[name="start"]')
  const end = tool.locator('input[name="end"]')
  const output = tool.getByRole('textbox', { name: text.output, exact: true })
  const generate = tool.getByRole('button', { name: text.generate, exact: true })
  await generate.press('Enter')
  await expect(title).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(text.errors.titleRequired)
  await expect(title).toHaveAccessibleDescription(text.errors.titleRequired)

  await title.fill('Quarterly review')
  await start.fill('2030-07-15T14:00')
  await end.fill('2030-07-15T13:59')
  await generate.press('Enter')
  await expect(end).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(text.errors.order)
  await expect(output).toHaveCount(0)
  await end.fill('2030-07-15T14:45')
  const notes = 'Meeting notes ' + '议🙂'.repeat(30)
  await tool.getByLabel(text.textLabel.description, { exact: true }).fill(notes)
  await generate.press('Enter')
  await expect(output).toBeVisible()
  const preview = await output.inputValue()
  expect(preview).toContain('DTSTART:20300715T140000Z\nDTEND:20300715T144500Z')
  expect(preview.replaceAll('\n ', '')).toContain('DESCRIPTION:' + notes)
  expect(preview).toMatch(/\nUID:[a-f0-9]{32}\n/)

  await tool.getByRole('button', { name: workbench.copy, exact: true }).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied.replaceAll('\r\n', '\n')).toBe(preview)
  const downloading = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).press('Enter')
  const download = await downloading
  expect(download.suggestedFilename()).toBe('event.ics')
  const file = readFileSync((await download.path())!, 'utf8')
  expect(file).toBe(preview.replaceAll('\n', '\r\n'))
  expect(file.endsWith('END:VCALENDAR\r\n')).toBe(true)
  expect(file.split('\r\n').every(line => Buffer.byteLength(line) <= 75)).toBe(true)

  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(output).toHaveValue(/SUMMARY:Project review/)
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp('\\b' + theme.toLowerCase() + '\\b'))
    await expect(start).toHaveCSS('color-scheme', theme.toLowerCase())
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath('desktop-' + theme.toLowerCase() + '.png'), animations: 'disabled' })
  }

  await tool.getByRole('button', { name: workbench.clear, exact: true }).press('Enter')
  await expect(title).toBeFocused()
  await expect(start).toHaveValue('')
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
  await expect(card.locator('a[href="/zh' + route + '"]')).toBeVisible()
  expect(apiRequests).toEqual([])
  expect(errors).toEqual([])
})

for (const locale of locales) {
  test(locale + ' mobile discovery, all-day event, localized error and FAQ', async ({ page }, info) => {
    const { text, content, workbench } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    const link = page.getByTestId('tool-card-' + id).locator('a[href="' + prefix + route + '"]')
    await expect(link).toHaveText(content.name)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + route)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og-image\.png$/)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /\/og-image\.png$/)

    const tool = page.locator('[data-tool="' + id + '"]')
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    const end = tool.locator('input[name="end"]')
    const output = tool.getByRole('textbox', { name: text.output, exact: true })
    await tool.getByRole('radio', { name: text.mode.allDay, exact: true }).check()
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(output).toHaveValue(/DTSTART;VALUE=DATE:20300715\nDTEND;VALUE=DATE:20300717/)
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(end).toHaveAccessibleName(text.dateLabel.allDay.end)
    await checkWidth(page)
    if (locale === 'zh' || rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(locale + '-mobile-success.png'), fullPage: true, animations: 'disabled' })
    }

    await end.fill('2030-07-14')
    const generate = tool.getByRole('button', { name: text.generate, exact: true })
    await generate.click()
    await expect(end).toBeFocused()
    await expect(end).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByRole('alert')).toHaveText(text.errors.dateOrder)
    await expect(end).toHaveAccessibleDescription(text.hint.allDay + ' ' + text.errors.dateOrder)
    await expect(output).toHaveCount(0)
    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    expect(await page.getByRole('main').innerText()).not.toMatch(/calendarEvent\.|tools\.icalendar-event-generator\.|workbench\.|seo\./)
    await checkWidth(page)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }
    await end.fill('2030-07-15')
    await generate.click()
    await expect(output).toHaveValue(/DTEND;VALUE=DATE:20300716/)
    await expect(tool.getByRole('alert')).toHaveCount(0)
  })
}
