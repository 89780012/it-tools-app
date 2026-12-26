import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'proportion-confidence-interval-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/proportion-confidence-interval-calculator-additions/en.json')
type SharedMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, proportionInterval: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: shared } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as SharedMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, shared, guide: tools[id],
    successes: tool.getByRole('textbox', { name: t.successes, exact: true }),
    trials: tool.getByRole('textbox', { name: t.trials, exact: true }),
    confidence: tool.getByRole('combobox', { name: t.confidence, exact: true }),
    output: tool.getByRole('textbox', { name: t.report, exact: true }),
    calculate: tool.getByRole('button', { name: t.calculate, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('calculates a Wilson interval by keyboard and exports the same JSON locally', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await expect(f.output).toHaveCount(0)
  const requests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) requests.push(request.url())
  })

  await f.successes.fill('42')
  await f.successes.press('Tab')
  await expect(f.trials).toBeFocused()
  await f.trials.fill('100')
  await f.trials.press('Tab')
  await expect(f.confidence).toBeFocused()
  await f.confidence.press('Tab')
  await expect(f.calculate).toBeFocused()
  await page.keyboard.press('Enter')
  for (const text of ['42%', '32.7984%', '51.7935%']) {
    await expect(f.tool.getByText(text, { exact: true })).toBeVisible()
  }
  const json = await f.output.inputValue()
  const result = JSON.parse(json)
  expect(result).toMatchObject({
    method: 'wilson-score', successes: 42, trials: 100, confidenceLevelPercent: 95, proportion: 0.42,
  })
  expect(result.lowerBound).toBeCloseTo(0.3279838267435474, 14)
  expect(result.upperBound).toBeCloseTo(0.5179351329695704, 14)

  await f.button(f.shared.copy).press('Enter')
  await expect(f.tool.getByText(f.shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.shared.download).click()])
  expect(download.suggestedFilename()).toBe('proportion-confidence-interval.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(json)
  expect(requests).toEqual([])

  await f.confidence.selectOption('99')
  await expect(f.output).toHaveCount(0)
  await f.calculate.click()
  const wider = JSON.parse(await f.output.inputValue())
  expect(wider.confidenceLevelPercent).toBe(99)
  expect(wider.lowerBound).toBeLessThan(result.lowerBound)
  expect(wider.upperBound).toBeGreaterThan(result.upperBound)
})

test('focuses invalid counts, preserves rare outcomes and clears stale results', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.successes.fill('1')
  await f.trials.fill('0')
  await f.calculate.click()
  const trialsError = f.t.errors.invalidTrials.replace('{limit}', '1,000,000,000')
  await expect(f.error).toHaveText(trialsError)
  await expect(f.trials).toBeFocused()
  await expect(f.trials).toHaveAttribute('aria-invalid', 'true')
  await expect(f.trials).toHaveAccessibleDescription(new RegExp(trialsError.replace('.', '\\.')))

  await f.trials.fill('1000000000')
  await f.confidence.selectOption('99')
  await f.calculate.click()
  await expect(f.tool.getByText('0.0000001%', { exact: true })).toBeVisible()
  await expect(f.tool.getByText('0.000000012%', { exact: true })).toBeVisible()

  await f.trials.fill('1')
  await f.successes.fill('2')
  await expect(f.output).toHaveCount(0)
  await expect(f.button(f.shared.download)).toHaveCount(0)
  await f.calculate.click()
  await expect(f.error).toHaveText(f.t.errors.tooManySuccesses)
  await expect(f.successes).toBeFocused()
  await f.successes.fill('0')
  await f.calculate.click()
  expect(JSON.parse(await f.output.inputValue())).toMatchObject({ lowerBound: 0, proportion: 0 })

  await f.button(f.shared.clear).press('Enter')
  await expect(f.successes).toBeFocused()
  await expect(f.successes).toHaveValue('')
  await expect(f.trials).toHaveValue('')
  await expect(f.confidence).toHaveValue('95')
  await expect(f.error).toHaveCount(0)
  await expect(f.output).toHaveCount(0)
  await expect(f.tool.getByRole('status')).toHaveText(f.t.waiting)
})

test('finds the tool in the full category, localized search, favorites and recent tools', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('二项比例')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const developer = sidebar.getByTestId('sidebar-category-developer')
  await developer.click()
  await expect(developer.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await expect(sidebar.getByTestId(/^sidebar-category-/).and(page.locator('[aria-expanded="true"]'))).toHaveCount(1)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const category = visibleToolsConfig.find(group => group.id === 'developer')!
  const toolPage = Math.floor(category.tools.findIndex(tool => tool.id === id) / 36) + 1
  for (let current = 1; current < toolPage; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Wilson score')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()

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

test('localizes the form, errors, results and expandable FAQ in twelve languages', async ({ page }, info) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const html = page.locator('html')
    const format = new Intl.NumberFormat(locale, { style: 'percent' })
    const limit = new Intl.NumberFormat(locale).format(1_000_000_000)
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.successes).toHaveAttribute('dir', 'ltr')
    await expect(f.confidence.getByRole('option')).toHaveText([0.9, 0.95, 0.99].map(value => format.format(value)))
    await f.calculate.click()
    await expect(f.error).toHaveText(f.t.errors.invalidSuccesses.replace('{limit}', limit))
    await f.button(f.shared.example).click()
    await expect(f.successes).toBeFocused()
    await expect(f.successes).toHaveValue('42')
    await expect(f.trials).toHaveValue('100')
    if (locale === 'ar') {
      await f.successes.fill('٤٢')
      await f.trials.fill('١٠٠')
    } else if (locale === 'hi') {
      await f.successes.fill('४२')
    }
    await f.calculate.click()
    const summary = f.tool.getByText(f.t.summary.replace('{confidence}', format.format(0.95)), { exact: true })
    await expect(summary).toBeVisible()
    await expect(f.tool.getByText(format.format(0.42), { exact: true })).toBeVisible()
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveValue(/"proportion": 0\.42/)
    await expect(f.button(f.shared.download)).toBeEnabled()

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/proportionInterval\.|tools\.proportion-confidence-interval-calculator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar') {
      const dock = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      const summaryRight = await summary.evaluate(element => {
        const text = document.createRange()
        text.selectNodeContents(element)
        return Math.max(...Array.from(text.getClientRects(), line => line.right))
      })
      expect(summaryRight).toBeLessThanOrEqual(dock.x)
    }
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(pageErrors).toEqual([])
})

test('fits on desktop and mobile in both color themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.shared.example).click()
  await f.calculate.click()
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
