import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'time-zone-meeting-planner'
const path = '/tools/' + id
const origin = 'https://www.toolkitpub.com'

function messages(locale: Locale) {
  const local = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8'))
  const core = JSON.parse(readFileSync(new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8'))
  return { labels: local.meetingPlanner, help: local.tools[id], shared: core.workbench }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('discovers and saves a handmade overnight schedule with the desktop keyboard', async ({ page }, info) => {
  const { labels, shared } = messages('en')
  const apiRequests: string[] = []
  const pageErrors: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url())
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-time')
  await category.press('Enter')
  const sidebarLinks = category.locator('..').locator('a[href^="/tools/"]')
  await expect(sidebarLinks.first()).toHaveAttribute('href', '/tools/time-converter')
  expect(await sidebarLinks.count()).toBeLessThanOrEqual(8)
  await sidebar.getByTestId('sidebar-browse-time').press('Enter')
  await expect(page.getByTestId('category-time')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId('tool-card-' + id)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('working hours overlap')
  const result = dialog.getByRole('link', { name: messages('en').help.name })
  await expect(result).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(result).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)

  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const date = tool.getByLabel(labels.date, { exact: true })
  const duration = tool.getByLabel(labels.duration, { exact: true })
  await button(labels.find).press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.date)
  await expect(date).toBeFocused()
  await date.fill('2026-12-11')
  await duration.fill('120')

  const add = button(labels.addParticipant)
  const zone = (row: number) => tool.getByLabel(labels.zone, { exact: true }).nth(row)
  await add.press('Enter')
  await expect(zone(2)).toBeFocused()
  await add.press('Enter')
  await add.press('Enter')
  await expect(add).toBeDisabled()
  await button('Remove participant 5').press('Enter')
  await expect(zone(3)).toBeFocused()
  await button('Remove participant 4').press('Enter')
  await button('Remove participant 3').press('Enter')
  await expect(zone(2)).toHaveCount(0)

  await zone(0).fill('UTC')
  await zone(1).fill('Asia/Tokyo')
  await expect(tool.locator('datalist option[value="Asia/Tokyo"]')).toHaveCount(1)
  const start = tool.getByLabel(labels.start, { exact: true })
  const end = tool.getByLabel(labels.end, { exact: true })
  await start.nth(0).fill('22:00')
  await end.nth(0).fill('22:00')
  await button(labels.find).press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.equal)
  await expect(end.nth(0)).toBeFocused()
  await end.nth(0).fill('02:00')
  await start.nth(1).fill('00:00')
  await end.nth(1).fill('24:00')
  await button(labels.find).press('Enter')
  await expect(tool.getByText('Matching windows: 2', { exact: true })).toBeVisible()
  const output = tool.getByRole('textbox', { name: labels.report })
  const report = await output.inputValue()
  expect(JSON.parse(report).windows).toMatchObject([
    { startUtc: '2026-12-11T00:00:00.000Z', endUtc: '2026-12-11T02:00:00.000Z', minutes: 120 },
    {
      startUtc: '2026-12-11T22:00:00.000Z',
      endUtc: '2026-12-12T00:00:00.000Z',
      minutes: 120,
      localTimes: [{ zone: 'UTC' }, { zone: 'Asia/Tokyo', start: '2026-12-12T07:00:00+09:00' }],
    },
  ])
  await button(shared.copy).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const pending = page.waitForEvent('download')
  await button(shared.download).press('Enter')
  const download = await pending
  expect(download.suggestedFilename()).toBe('meeting-windows.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(report)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  await duration.fill('121')
  await expect(output).toHaveCount(0)
  await button(labels.find).press('Enter')
  await expect(tool.getByRole('status')).toHaveText(labels.noMatch)
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await button(shared.clear).press('Enter')
  await expect(date).toBeFocused()
  await expect(date).toHaveValue('')
  await expect(zone(0)).toHaveValue('')
  await expect(duration).toHaveValue('30')
  await expect(tool.getByRole('status')).toHaveText(labels.empty)

  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId('view-' + view).click()
    await page.reload()
    await expect(page.getByTestId('view-' + view)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  await page.getByTestId('tool-search').fill('IANA')
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(page.getByTestId('tool-search')).toHaveValue('IANA')
  await expect(card.getByRole('link')).toHaveAttribute('href', '/zh' + path)
  expect(apiRequests).toEqual([])
  expect(pageErrors).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, localized result and validation, and FAQ`, async ({ page }, info) => {
    const { labels, shared, help } = messages(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')

    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(help.name)
    const link = page.getByTestId('tool-card-' + id).getByRole('link')
    await expect(link).toHaveAttribute('href', prefix + path)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + path)
    await expect(page.locator('main h1')).toHaveText(help.name)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + prefix + path)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', origin + '/og-image.png')
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', origin + '/og-image.png')

    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    const resultCount = labels.found.replace('{count}', new Intl.NumberFormat(locale).format(1))
    await expect(tool.getByText(resultCount, { exact: true })).toBeVisible()
    await expect(tool.getByText('2026-06-15 22:00 +09:00', { exact: true })).toBeVisible()
    const start = await tool.getByLabel(labels.start, { exact: true }).first().boundingBox()
    const end = await tool.getByLabel(labels.end, { exact: true }).first().boundingBox()
    expect(start!.y).toBe(end!.y)
    const output = tool.getByRole('textbox', { name: labels.report, exact: true })
    await expect(output).toHaveAttribute('dir', 'ltr')
    expect(JSON.parse(await output.inputValue()).windows[0].minutes).toBe(60)

    const question = page.getByRole('button', { name: help.faq[0].question, exact: true })
    const answer = page.getByText(help.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByText(help.introduction, { exact: true })).toBeVisible()
    for (const step of help.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    await expect(tool).not.toContainText('meetingPlanner.')
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })

    const zone = tool.getByLabel(labels.zone, { exact: true }).nth(1)
    await zone.fill('Europe/Nowhere')
    await tool.getByRole('button', { name: labels.find, exact: true }).click()
    await expect(zone).toBeFocused()
    await expect(zone).toHaveAttribute('aria-invalid', 'true')
    await expect(zone).toHaveAccessibleDescription(labels.zoneHint + ' ' + labels.errors.zone)
    await expect(tool.getByRole('alert')).toHaveText(labels.errors.zone)
    await expect(output).toHaveCount(0)
    await checkWidth(page)
    if (rtl) await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), animations: 'disabled' })
  })
}
