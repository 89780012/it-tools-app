import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { headingOutlineLimits } from '../src/lib/html-heading-outline'

const id = 'html-heading-outline'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/html-heading-outline-additions/en.json')
type SharedMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { headingOutline: t, tools } = JSON.parse(readFileSync(new URL(
    `../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url,
  ), 'utf8')) as Messages
  const { workbench: w } = JSON.parse(readFileSync(new URL(
    `../src/i18n/messages/core-additions/${locale}.json`, import.meta.url,
  ), 'utf8')) as SharedMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id], submit: button(t.analyze), alert: tool.getByRole('alert'),
    input: tool.getByRole('textbox', { name: t.source, exact: true }),
    status: tool.getByRole('status').first(),
    list: tool.getByRole('list', { name: t.outline, exact: true }),
  }
}

test('checks locally, paginates headings and exports a complete JSON report through both actions', async ({ page }) => {
  const resourceRequests: string[] = []
  page.on('request', request => { if (request.url().includes('/outline-resource-probe')) resourceRequests.push(request.url()) })
  await page.goto(route)
  const { tool, input, submit, list, button, t, w } = controls(page)
  await expect(submit).toBeEnabled()
  const headings = Array.from({ length: 16 }, (_, index) => `<h2 id="part-${index + 1}">Part ${index + 1}</h2>`)
  await input.fill(`<h1 id="title" onclick="document.body.dataset.outlineProbe='run'">Guide <img src="/outline-resource-probe" alt="&amp; index"></h1>
    ${headings.join('\n')}<h4>Appendix</h4><h2>&nbsp;</h2>
    <iframe src="/outline-resource-probe"></iframe><script>document.body.dataset.outlineProbe='run'</script>`)
  await input.press('Tab')
  await expect(submit).toBeFocused()
  await submit.press('Enter')
  await expect(tool.getByText('19 headings · 1 at H1 · 2 flagged')).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(15)
  await expect(list.getByRole('listitem').first()).toContainText('Guide & index')
  await button('Next').click()
  await expect(list.getByRole('listitem')).toHaveCount(4)
  await expect(list.getByText('Heading level skips from H2 to H4.')).toBeVisible()
  await tool.getByRole('checkbox', { name: t.flaggedOnly }).press('Space')
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByText(t.issues.emptyText)).toBeVisible()
  await expect(button('Next')).toHaveCount(0)

  await button(w.copy).click()
  await expect(tool.getByText(w.copied, { exact: true })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  const report = JSON.parse(copied)
  expect(report.counts).toEqual({ total: 19, h1: 1, flagged: 2 })
  expect(report.headings).toHaveLength(19)
  expect(report.headings[0]).toEqual({ level: 1, id: 'title', text: 'Guide & index', issues: [] })
  expect(report.headings.at(-2)).toMatchObject({ level: 4, text: 'Appendix', issues: [{ code: 'skippedLevel', previousLevel: 2 }] })
  const [download] = await Promise.all([page.waitForEvent('download'), button(w.download).click()])
  expect(download.suggestedFilename()).toBe(`${id}.json`)
  expect(await readFile((await download.path())!, 'utf8')).toBe(copied)
  expect(resourceRequests).toEqual([])
  await expect(page.locator('body')).not.toHaveAttribute('data-outline-probe', 'run')

  await button(w.clear).click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await expect(list).toHaveCount(0)
  await expect(button(w.download)).toHaveCount(0)
})

test('rejects oversized input and recovers with valid markup that has no headings', async ({ page }) => {
  await page.goto(route)
  const { input, submit, alert, t, status, tool } = controls(page)
  await expect(submit).toBeEnabled()
  await input.fill('a'.repeat(headingOutlineLimits.characters + 1))
  await submit.click()
  await expect(alert).toContainText('100,000 UTF-16 code units')
  await expect(input).toBeFocused()
  await input.fill('<h1>Heading</h1>'.repeat(headingOutlineLimits.headings + 1))
  await submit.click()
  await expect(alert).toContainText('more than 250 headings')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await input.fill('<p>A paragraph without headings</p>')
  await expect(alert).toHaveCount(0)
  await submit.click()
  await expect(status).toHaveText('0 headings · 0 at H1 · 0 flagged')
  await expect(tool.getByText(t.noHeadings)).toBeVisible()
})

test('finds the tool through the full frontend category, ranked search, favorites and recent views', async ({ page }) => {
  await page.goto('/zh')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-frontend')
  if (await category.getAttribute('aria-expanded') === 'false') await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-frontend').click()
  await expect(page.getByTestId('category-frontend')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('tool-search').fill('标题跳级')
  await expect(page.locator('[data-testid^="tool-card-"]').first()).toHaveAttribute('data-testid', `tool-card-${id}`)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('网页标题层级')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="/zh${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', `/zh${route}`)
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
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('renders 12 localized forms, validation errors, results and keyboard-expandable FAQ', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    await page.goto(locale === 'en' ? route : `/${locale}${route}`)
    const { tool, input, button, alert, submit, t, w, guide, list, status } = controls(page, locale)
    const direction = locale === 'ar' ? 'rtl' : 'ltr'
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', direction)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
    await expect(status).toHaveText(t.waiting)
    await submit.click()
    await expect(alert).toHaveText(t.errors.empty)
    await expect(input).toBeFocused()
    const numbers = new Intl.NumberFormat(locale)
    const hint = t.hint.replace('{characters}', numbers.format(headingOutlineLimits.characters))
      .replace('{headings}', numbers.format(headingOutlineLimits.headings))
    await expect(input).toHaveAccessibleDescription(hint + ' ' + t.errors.empty)
    await button(w.example).click()
    await expect(input).toBeFocused()
    await input.press('Tab')
    await submit.press('Enter')
    await expect(list.getByRole('listitem')).toHaveCount(5)
    await expect(status).toHaveText(t.summary.replace('{total}', numbers.format(5)).replace('{h1}', numbers.format(1)).replace('{flagged}', numbers.format(2)))
    await expect(list.getByText(t.issues.skippedLevel.replace('{from}', 'H2').replace('{to}', 'H4'), { exact: true })).toBeVisible()
    await expect(input).toHaveCSS('direction', 'ltr')
    await expect(list).toHaveCSS('direction', direction)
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
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-390.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('keeps the form and export reachable on phones and desktops in both themes', async ({ page }, info) => {
  await page.goto(route)
  const { button, t, w, submit, status } = controls(page)
  await expect(submit).toBeEnabled()
  await button(w.example).press('Enter')
  await submit.press('Enter')
  await expect(status).toHaveText('5 headings · 1 at H1 · 2 flagged')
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
      await expect(page.getByRole('menu')).toBeHidden()
      await expect(page.locator('html')).toHaveClass(new RegExp(theme.toLowerCase()))
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await button(w.download).click({ trial: true })
      await expect(page.getByRole('group', { name: t.report, exact: true })).toBeVisible()
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true })
    }
  }
})
