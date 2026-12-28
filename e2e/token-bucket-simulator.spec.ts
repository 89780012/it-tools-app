import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'token-bucket-simulator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/token-bucket-simulator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, tokenBucketSimulator: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const textbox = (name: string) => tool.getByRole('textbox', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id],
    inputs: [textbox(t.capacity), textbox(t.rate), textbox(t.initial), textbox(t.requests)],
    requests: textbox(t.requests), simulate: button(t.simulate), error: tool.getByRole('alert'),
    status: tool.getByRole('status').first(), outcomes: tool.getByRole('list', { name: t.outcomes }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('runs the sample by keyboard, exports all rows across pages and resets the form', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.inputs[0]).toBeFocused()
  for (const input of f.inputs.slice(1)) {
    await page.keyboard.press('Tab')
    await expect(input).toBeFocused()
  }
  await page.keyboard.press('Tab')
  await expect(f.simulate).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.status).toHaveText('Allowed: 4 · Rejected: 3')
  const items = f.outcomes.getByRole('listitem')
  await expect(items).toHaveCount(7)
  await expect(items.nth(1)).toContainText('Insufficient tokens')
  await expect(items.nth(1).getByText('400', { exact: true })).toBeVisible()
  await expect(items.nth(5)).toContainText('Above capacity')
  await expect(items.nth(5)).toContainText('No finite wait')

  await f.requests.fill(['0,1', ...Array.from({ length: 25 }, () => '400,1')].join('\n'))
  await expect(f.outcomes).toHaveCount(0)
  await expect(f.button(f.w.copy)).toHaveCount(0)
  await f.simulate.press('Enter')
  await expect(items).toHaveCount(25)
  const next = f.button('Next')
  await next.press('Enter')
  await expect(items).toHaveCount(1)
  await expect(items.getByText('26', { exact: true })).toBeVisible()
  await expect(next).toBeDisabled()
  await f.button('Previous').press('Enter')
  await expect(items).toHaveCount(25)

  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  const report = JSON.parse(copied)
  expect(report).toMatchObject({ capacityTokens: 5, refillTokensPerSecond: 2.5, initialTokens: 5, allowed: 6, rejected: 20 })
  expect(report.rows).toHaveLength(26)
  expect(report.rows.at(-1)).toMatchObject({ line: 26, status: 'insufficient', waitMs: 400 })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('token-bucket-report.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(copied)
  await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', {
    value: async () => { throw new DOMException('Clipboard unavailable', 'NotAllowedError') },
  }))
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.t.copyError, { exact: true })).toBeVisible()

  await f.button(f.w.clear).press('Enter')
  await expect(f.inputs[0]).toBeFocused()
  for (const input of f.inputs) await expect(input).toHaveValue('')
  await expect(f.outcomes).toHaveCount(0)
  await expect(f.status).toHaveText(f.t.waiting)
})

test('finds the simulator via Chinese search, full API category, keyboard search and personal views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('接口限流')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-api')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page.getByTestId('category-api')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('token bucket rate limiting')
  const match = dialog.locator(`a[href="${route}"]`)
  await expect(match).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/retry-after-calculator"]')).toBeVisible()

  await page.getByTestId('tool-page-favorite').press('Enter')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
})

test('validates and recovers in 12 languages on mobile, with localized guides and working FAQ', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const number = new Intl.NumberFormat(locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await f.simulate.click()
    await expect(f.error).toHaveText(f.t.errors.capacity.replace('{tokens}', number.format(1_000_000)))
    await expect(f.inputs[0]).toBeFocused()
    await expect(f.inputs[0]).toHaveAttribute('aria-invalid', 'true')
    await f.button(f.w.example).click()
    const example = await f.requests.inputValue()
    expect(await f.requests.evaluate(field => field.scrollHeight <= field.clientHeight), `Example fits in ${locale}`).toBe(true)
    await f.requests.fill('100,1\n\n99,1')
    await f.simulate.click()
    await expect(f.error).toHaveText(f.t.errors.order.replace('{line}', number.format(3)))
    await expect(f.requests).toBeFocused()
    await expect(f.requests).toHaveAttribute('aria-describedby', `${id}-request-hint ${id}-error`)
    await expect(f.outcomes).toHaveCount(0)
    await f.requests.fill(example)
    await f.simulate.click()
    await expect(f.status).toHaveText(f.t.summary.replace('{allowed}', number.format(4)).replace('{rejected}', number.format(3)))
    await expect(f.outcomes.getByRole('listitem').nth(5)).toContainText(f.t.statuses.overCapacity)
    await expect(f.error).toHaveCount(0)
    for (const field of f.inputs) await expect(field).toHaveCSS('direction', 'ltr')
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[1]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/tokenBucketSimulator\.|tools\.token-bucket-simulator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      const cat = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      for (const control of [...f.inputs, f.simulate, f.button(f.w.copy), f.button(f.w.download)]) {
        const box = (await control.boundingBox())!
        expect(box.x + box.width).toBeLessThanOrEqual(cat.x)
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('fits phone and desktop viewports in both themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).click()
  await f.simulate.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.outcomes.getByRole('listitem')).toHaveCount(7)
      const capacity = (await f.inputs[0].boundingBox())!
      const rate = (await f.inputs[1].boundingBox())!
      if (width === 390) expect(rate.y).toBeGreaterThan(capacity.y + capacity.height)
      else expect(rate.x).toBeGreaterThan(capacity.x + capacity.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
