import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { cssSelectorExample } from '../src/lib/css-selector-tester'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'css-selector-tester'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/css-selector-tester-additions/en.json')
type SharedMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, cssSelectorTester: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: shared } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as SharedMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, shared, guide: tools[id],
    html: tool.getByRole('textbox', { name: t.html, exact: true }),
    selector: tool.getByRole('textbox', { name: t.selector, exact: true }),
    output: tool.getByRole('textbox', { name: t.report, exact: true }),
    matches: tool.getByRole('list', { name: t.matches }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('matches browser-parsed HTML by keyboard and copies or downloads the JSON report', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  const resourceRequests: string[] = []
  await page.route('https://fixture.invalid/**', request => {
    resourceRequests.push(request.url())
    return request.abort()
  })
  let dialogs = 0
  page.on('dialog', dialog => { dialogs++; void dialog.dismiss() })
  await page.evaluate(() => {
    customElements.define('selector-test-probe', class extends HTMLElement {
      constructor() {
        super()
        document.documentElement.dataset.selectorProbe = 'upgraded'
      }
    })
  })

  await f.html.fill(`${cssSelectorExample.html}
<script>alert('script executed')</script>
<img src="https://fixture.invalid/image.png" onerror="alert('handler executed')">
<iframe src="https://fixture.invalid/frame"></iframe>
<link rel="stylesheet" href="https://fixture.invalid/styles.css">
<style>@import url(https://fixture.invalid/import.css);</style>
<selector-test-probe></selector-test-probe>`)
  await f.html.press('Tab')
  await expect(f.selector).toBeFocused()
  // The fragment query uses native selector support, including :has().
  const selector = '#release, .tasks:has(> .done) > .task:not(.done),\nimg'
  await f.selector.fill(selector)
  await f.selector.press('Tab')
  await expect(f.button(f.t.test)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.tool.getByText('Matches found: 3')).toBeVisible()
  await expect(f.matches.getByRole('listitem')).toHaveCount(3)
  await expect(f.matches.getByRole('listitem').first()).toContainText('Write the documentation')
  const json = await f.output.inputValue()
  expect(JSON.parse(json)).toEqual({ selector, matchCount: 3, matches: [
    { tag: 'li', id: null, classes: 'task', text: 'Write the documentation' },
    { tag: 'li', id: 'release', classes: 'task', text: 'Prepare the release' },
    { tag: 'img', id: null, classes: null, text: '' },
  ] })

  await f.button(f.shared.copy).press('Enter')
  await expect(f.tool.getByText(f.shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.shared.download).click()])
  expect(download.suggestedFilename()).toBe('css-selector-matches.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(json)
  await expect(page.locator('script').filter({ hasText: 'script executed' })).toHaveCount(0)
  await expect(page.locator('[src^="https://fixture.invalid/"], [href^="https://fixture.invalid/"], selector-test-probe')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveAttribute('data-selector-probe', 'upgraded')
  expect(dialogs).toBe(0)
  expect(resourceRequests).toEqual([])
})

test('focuses invalid fields, pages large results, distinguishes zero matches and clears the form', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.t.test).click()
  await expect(f.error).toHaveText(f.t.errors.htmlRequired)
  await expect(f.html).toBeFocused()
  await f.html.fill(Array.from({ length: 501 }, (_, index) => `<p>Row ${index + 1}</p>`).join('\n'))
  await f.selector.fill('p[')
  await f.button(f.t.test).click()
  await expect(f.error).toHaveText(f.t.errors.invalidSelector)
  await expect(f.selector).toBeFocused()
  await expect(f.selector).toHaveAttribute('aria-invalid', 'true')
  expect(await f.selector.getAttribute('aria-describedby')).toContain(`${id}-selector-error`)

  await f.selector.fill('p')
  await f.button(f.t.test).click()
  await expect(f.tool.getByText('Matches found: 501')).toBeVisible()
  await expect(f.tool.getByText(f.t.truncated.replace('{limit}', '500'))).toBeVisible()
  await expect(f.matches.getByRole('listitem')).toHaveCount(10)
  await expect(f.button('Previous')).toBeDisabled()
  await f.button('Next').click()
  await expect(f.matches.getByRole('listitem').first()).toContainText('Row 11')
  const report = JSON.parse(await f.output.inputValue())
  expect(report.matchCount).toBe(501)
  expect(report.matches).toHaveLength(500)
  expect(report.matches.at(-1)?.text).toBe('Row 500')

  await f.selector.fill('.missing')
  await expect(f.output).toHaveCount(0)
  await f.button(f.t.test).click()
  await expect(f.tool.getByText('Matches found: 0')).toBeVisible()
  await expect(f.error).toHaveCount(0)
  expect(JSON.parse(await f.output.inputValue())).toEqual({ selector: '.missing', matchCount: 0, matches: [] })
  await f.button(f.shared.clear).press('Enter')
  await expect(f.html).toBeFocused()
  await expect(f.html).toHaveValue('')
  await expect(f.selector).toHaveValue('')
  await expect(f.output).toHaveCount(0)
})

test('discovers the tool in localized search, its complete category, favorites and recent tools', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('选择器匹配')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const frontend = sidebar.getByTestId('sidebar-category-frontend')
  await frontend.click()
  await expect(frontend.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-frontend').click()
  await expect(page.getByTestId('category-frontend')).toHaveAttribute('aria-pressed', 'true')
  const category = visibleToolsConfig.find(group => group.id === 'frontend')!
  const position = category.tools.findIndex(tool => tool.id === id)
  expect(position).toBeGreaterThanOrEqual(0)
  for (let current = 0; current < Math.floor(position / 36); current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('querySelectorAll')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await page.getByTestId('tool-page-favorite').click()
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

test('localizes controls, errors, results and expandable FAQ in all twelve languages', async ({ page }, info) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.html).toHaveAttribute('dir', 'ltr')
    await expect(f.selector).toHaveAttribute('dir', 'ltr')
    await f.button(f.shared.example).click()
    await expect(f.html).toBeFocused()
    await f.selector.fill('li[')
    await f.button(f.t.test).click()
    await expect(f.error).toHaveText(f.t.errors.invalidSelector)
    await f.button(f.shared.example).click()
    await expect(f.selector).toHaveValue(cssSelectorExample.selector)
    await f.button(f.t.test).click()
    await expect(f.tool.getByText(f.t.summary.replace('{count}', new Intl.NumberFormat(locale).format(2)))).toBeVisible()
    await expect(f.matches.getByRole('listitem')).toHaveCount(2)
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveValue(/"matchCount": 2/)
    await expect(f.button(f.shared.download)).toBeEnabled()

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/cssSelectorTester\.|tools\.css-selector-tester\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar') {
      const dock = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      for (const name of [f.t.test, f.shared.example, f.shared.clear]) {
        const button = (await f.button(name).boundingBox())!
        expect(button.x + button.width).toBeLessThanOrEqual(dock.x)
      }
    }
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(pageErrors).toEqual([])
})

test('fits desktop and mobile in both color themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.shared.example).click()
  await f.button(f.t.test).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.output).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
