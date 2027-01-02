import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { acceptLimits } from '../src/lib/http-accept-negotiator'

const id = 'http-accept-negotiator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/http-accept-negotiator-additions/en.json')
type SharedMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { httpAccept: t, tools } = JSON.parse(readFileSync(new URL(
    `../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url,
  ), 'utf8')) as Messages
  const { workbench: shared } = JSON.parse(readFileSync(new URL(
    `../src/i18n/messages/core-additions/${locale}.json`, import.meta.url,
  ), 'utf8')) as SharedMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    t, shared, tool, button, guide: tools[id],
    header: tool.getByRole('textbox', { name: t.header, exact: true }),
    offers: tool.getByRole('textbox', { name: t.offers, exact: true }),
    submit: button(t.submit),
    results: tool.getByRole('list', { name: t.details, exact: true }),
    status: tool.getByRole('status').first(),
    alert: tool.getByRole('alert'),
  }
}

test('shows which ranges govern each offer and exports the same report by copy and download', async ({ page }) => {
  // Keep the site's analytics scripts from sending scroll events during the export check.
  await page.route(/^https:\/\/(?:www\.googletagmanager\.com|analytics\.ahrefs\.com)\//, route => route.abort())
  const requests: string[] = []
  await page.goto(route)
  const { header, offers, submit, results, status, button, shared, tool } = controls(page)
  await expect(submit).toBeEnabled()
  page.on('request', request => { if (['fetch', 'xhr'].includes(request.resourceType())) requests.push(request.url()) })
  await header.fill('Accept: text/html;q=0, application/json;q=0.8, text/*;q=0.3')
  await offers.fill('text/html; charset=UTF-8\n\napplication/json\ntext/plain\nimage/png')
  await offers.press('Tab')
  await expect(submit).toBeFocused()
  await submit.press('Enter')
  await expect(status).toHaveText('Preferred media type application/json')
  const rows = results.getByRole('listitem')
  await expect(rows).toHaveCount(4)
  await expect(rows.nth(0)).toContainText('Excluded q=0')
  await expect(rows.nth(1)).toContainText('Line 3')
  await expect(rows.nth(2)).toContainText('Matching range text/*')
  await expect(rows.nth(3)).toContainText('No matching range')

  await button(shared.copy).click()
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(copied)).toEqual({
    accept: 'Accept: text/html;q=0, application/json;q=0.8, text/*;q=0.3',
    preferredLine: 3,
    offers: [
      { line: 1, mediaType: 'text/html; charset=UTF-8', matchedRange: 'text/html', quality: 0 },
      { line: 3, mediaType: 'application/json', matchedRange: 'application/json', quality: 0.8 },
      { line: 4, mediaType: 'text/plain', matchedRange: 'text/*', quality: 0.3 },
      { line: 5, mediaType: 'image/png', matchedRange: null, quality: null },
    ],
  })
  const [download] = await Promise.all([page.waitForEvent('download'), button(shared.download).click()])
  expect(download.suggestedFilename()).toBe(id + '.json')
  expect(await readFile((await download.path())!, 'utf8')).toBe(copied)
  expect(requests).toEqual([])

  await button(shared.clear).click()
  await expect(header).toBeFocused()
  await expect(header).toHaveValue('')
  await expect(offers).toHaveValue('')
  await expect(results).toHaveCount(0)
  await expect(button(shared.download)).toHaveCount(0)
})

test('focuses the invalid field, clears stale results on edits, and distinguishes empty from absent Accept', async ({ page }) => {
  await page.goto(route)
  const { header, offers, submit, alert, results, status, t } = controls(page)
  await expect(submit).toBeEnabled()
  await offers.fill('text/plain\nimage/png')
  await submit.click()
  await expect(status).toHaveText('Preferred media type text/plain')
  await header.fill('Accept:')
  await expect(results).toHaveCount(0)
  await submit.click()
  await expect(status).toHaveText(t.noMatch)
  await expect(results.getByText(t.unmatched)).toHaveCount(2)
  await header.fill('text/plain;q=1.001')
  await submit.click()
  await expect(alert).toHaveText(t.errors.weight.replace('{position}', '1'))
  await expect(header).toBeFocused()
  await expect(header).toHaveAttribute('aria-invalid', 'true')
  await header.fill('text/plain')
  await offers.fill('text/plain\n\ntext/*')
  await submit.click()
  await expect(alert).toHaveText(t.errors.offerSyntax.replace('{position}', '3'))
  await expect(offers).toBeFocused()
  await expect(offers).toHaveAttribute('aria-invalid', 'true')
  await offers.fill('text/plain\nimage/png')
  await expect(alert).toHaveCount(0)
  await submit.click()
  await expect(status).toHaveText('Preferred media type text/plain')
})

test('finds the tool in the full API category, ranked global search, favorites and recent history', async ({ page }) => {
  await page.goto('/zh')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-api')
  if (await category.getAttribute('aria-expanded') === 'false') await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page.getByTestId('category-api')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', '/zh' + route)
  await page.getByTestId('tool-search').fill('媒体类型协商')
  await expect(page.locator('[data-testid^="tool-card-"]').first()).toHaveAttribute('data-testid', `tool-card-${id}`)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('内容协商')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="/zh${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', '/zh' + route)
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(9)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', '/zh' + route)
})

test('localizes the interaction and expands an FAQ by keyboard in each language', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    await page.goto(locale === 'en' ? route : `/${locale}${route}`)
    const { t, shared, tool, button, guide, submit, header, offers, alert, status, results } = controls(page, locale)
    const direction = locale === 'ar' ? 'rtl' : 'ltr'
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', direction)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
    await expect(status).toHaveText(t.waiting)
    await submit.click()
    await expect(alert).toHaveText(t.errors.offersRequired)
    await expect(offers).toBeFocused()
    const numbers = new Intl.NumberFormat(locale)
    const hint = t.offersHint.replace('{offers}', numbers.format(acceptLimits.offers))
      .replace('{characters}', numbers.format(acceptLimits.characters))
    await expect(offers).toHaveAccessibleDescription(hint + ' ' + t.errors.offersRequired)
    await button(shared.example).click()
    await expect(header).toBeFocused()
    await expect(header).toHaveCSS('direction', 'ltr')
    await expect(offers).toHaveCSS('direction', 'ltr')
    await header.press('Tab')
    await expect(offers).toBeFocused()
    await offers.press('Tab')
    await expect(submit).toBeFocused()
    await submit.press('Enter')
    await expect(status).toHaveText(t.preferred + ' application/json')
    await expect(results.getByRole('listitem')).toHaveCount(4)
    await expect(results.getByText(t.excluded, { exact: false })).toBeVisible()
    await expect(results).toHaveCSS('direction', direction)
    await expect(page.getByText(guide.introduction, { exact: true })).toBeVisible()
    for (const step of guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = page.getByRole('button', { name: guide.faq[0].question, exact: true })
    await expect(faq).toHaveAttribute('aria-expanded', 'false')
    await faq.press('Enter')
    await expect(faq).toHaveAttribute('aria-expanded', 'true')
    const answer = page.getByText(guide.faq[0].answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport({ ratio: 0.9 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (['ar', 'zh', 'hi'].includes(locale)) {
      if (locale === 'ar') {
        await page.getByRole('button', { name: 'Toggle theme' }).click()
        await page.getByRole('menuitem', { name: 'الوضع الداكن', exact: true }).click()
        await expect(page.locator('html')).toHaveClass(/dark/)
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-390.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('keeps inputs and results reachable on phones and desktops in both themes', async ({ page }, info) => {
  await page.goto(route)
  const { button, t, shared, submit, status } = controls(page)
  await expect(submit).toBeEnabled()
  await button(shared.example).press('Enter')
  await submit.press('Enter')
  await expect(status).toHaveText('Preferred media type application/json')
  for (const [width, height] of [[320, 844], [680, 360], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    if (width === 320) await expect(submit).toBeInViewport({ ratio: 1 })
    const input = (await submit.boundingBox())!
    const output = (await status.boundingBox())!
    if (width < 1024) expect(output.y).toBeGreaterThan(input.y + input.height)
    else expect(output.x).toBeGreaterThan(input.x + input.width)
    for (const theme of width === 680 ? ['Light'] : ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(theme.toLowerCase()))
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await button(shared.download).click({ trial: true })
      await expect(page.getByRole('group', { name: t.report, exact: true })).toBeVisible()
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
