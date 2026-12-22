import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { robotsExample } from '../src/lib/robots-txt-tester'

const id = 'robots-txt-tester'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/robots-txt-tester-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { tools, robotsTester: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, workbench, guide: tools[id],
    text: tool.getByRole('textbox', { name: t.text, exact: true }),
    agent: tool.getByRole('textbox', { name: t.agent, exact: true }),
    target: tool.getByRole('textbox', { name: t.target, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    summary: tool.getByTestId('robots-summary'),
    rule: tool.getByTestId('robots-rule'),
    error: tool.getByRole('alert'),
  }
}

test('reviews the winning rule, retests a query variant and exports the local decision', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.workbench.example).click()
  await expect(f.text).toBeFocused()
  await expect(f.text).toHaveValue(robotsExample.text)
  await expect(f.target).toHaveValue(robotsExample.target)
  const requests: string[] = []
  page.on('request', request => requests.push(request.url()))
  await f.target.press('Tab')
  await expect(f.button(f.t.test)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.summary.getByText(f.t.decisions.allow, { exact: true })).toBeVisible()
  await expect(f.summary.getByText(f.t.winningRule.replace('{line}', '3'), { exact: true })).toBeVisible()
  await expect(f.rule).toHaveText('Allow: /draft/preview$')

  await f.target.fill(`https://example.com${robotsExample.target}?draft=1#notes`)
  await expect(f.summary).toHaveCount(0)
  await f.target.press('Enter')
  await expect(f.summary.getByText(f.t.decisions.disallow, { exact: true })).toBeVisible()
  await expect(f.rule).toHaveText('Disallow: /draft/')
  expect(requests).toEqual([])

  await f.button(f.workbench.copy).click()
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(clipboard)).toMatchObject({
    agent: 'ExampleBot', path: '/draft/preview?draft=1', decision: 'disallow', group: 'wildcard',
    matchedRules: 1, rule: { directive: 'disallow', pattern: '/draft/', line: 2 }, warningCount: 0,
  })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('robots-test.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(clipboard)
})

test('rejects malformed values, explains ignored lines and clears the workspace', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.t.test).click()
  await expect(f.error).toHaveText(f.t.errors.agent)
  await expect(f.agent).toBeFocused()
  await expect(f.agent).toHaveAccessibleDescription(f.t.errors.agent)
  await f.agent.fill('ExampleBot')
  await f.target.fill('/bad%1')
  await f.target.press('Enter')
  await expect(f.error).toHaveText(f.t.errors.target)
  await expect(f.target).toBeFocused()
  await expect(f.target).toHaveAttribute('aria-invalid', 'true')
  await expect(f.target).toHaveAccessibleDescription(f.t.errors.target)
  await f.text.fill('User-agent: *\nDisallow /invalid\nDisallow: /blocked')
  await f.target.fill('/blocked')
  await f.target.press('Enter')
  await expect(f.error).toHaveCount(0)
  await expect(f.rule).toHaveText('Disallow: /blocked')
  const warning = f.tool.getByTestId('robots-warnings')
  await expect(warning).toContainText(f.t.warningsTitle.replace('{count}', '1'))
  await expect(warning.getByRole('listitem')).toHaveText(`Line 2: ${f.t.warnings.syntax}`)

  await f.button(f.workbench.clear).press('Enter')
  await expect(f.text).toBeFocused()
  await expect(f.text).toHaveValue('')
  await expect(f.agent).toHaveValue('')
  await expect(f.target).toHaveValue('')
  await expect(warning).toHaveCount(0)
  await expect(f.button(f.workbench.copy)).toHaveCount(0)
  await f.agent.fill('ExampleBot')
  await f.target.fill('/')
  await f.target.press('Enter')
  await expect(f.summary.getByText(f.t.reasons.noGroup, { exact: true })).toBeVisible()
})

test('finds the tester through localized search, the full network category and keyboard search', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('抓取权限')
  await expect(card.getByRole('link', { name: 'robots.txt 规则测试器' })).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const network = sidebar.getByTestId('sidebar-category-network')
  await network.click()
  await expect(network.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-network').click()
  await expect(page.getByTestId('category-network')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('crawler access')
  await page.keyboard.press('ArrowDown')
  await expect(search.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

  const favorite = page.getByTestId('tool-page-favorite')
  await favorite.click()
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('localizes the controls, errors, decision, guide and FAQ in all twelve languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = form(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)
    await f.button(f.t.test).click()
    await expect(f.error).toHaveText(f.t.errors.agent)
    await f.button(f.workbench.example).click()
    await expect(f.text).toHaveAttribute('dir', 'ltr')
    await expect(f.target).toHaveAttribute('dir', 'ltr')
    await f.target.fill('example.com')
    await f.button(f.t.test).click()
    await expect(f.error).toHaveText(f.t.errors.target)
    await f.target.fill(robotsExample.target)
    await f.button(f.t.test).click()
    await expect(f.summary.getByText(f.t.decisions.allow, { exact: true })).toBeVisible()
    await expect(f.summary.getByText(f.t.groups.wildcard, { exact: true })).toBeVisible()
    await expect(f.rule.getByText('Allow: /draft/preview$', { exact: true })).toHaveAttribute('dir', 'ltr')
    await f.text.fill(`${robotsExample.text}\nAllow: invalid`)
    await f.button(f.t.test).click()
    await expect(f.tool.getByTestId('robots-warnings')).toContainText(f.t.warnings.pattern)
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    const answer = page.getByText(faq.answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport()
    await expect(f.tool).not.toContainText(/robotsTester\.|tools\.robots-txt-tester\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true })
    }
  }
  expect(errors).toEqual([])
})

test('keeps the form and result readable in both themes on desktop and mobile', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(route)
  const f = form(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.test).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      const input = (await f.text.boundingBox())!
      const result = (await f.summary.boundingBox())!
      if (width === 390) {
        expect(input.x).toBeCloseTo(result.x, 0)
        expect(result.y).toBeGreaterThan(input.y + input.height)
      } else {
        expect(result.x).toBeGreaterThan(input.x + input.width)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true })
    }
  }
})
