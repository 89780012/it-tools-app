import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'compound-interest-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/compound-interest-calculator-additions/en.json')
type CoreMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function labels(locale: Locale) {
  const { tools, compoundInterest } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Messages
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as CoreMessages
  return { guide: tools[id], t: compoundInterest, workbench }
}

function controls(page: Page, locale: Locale) {
  const { t, workbench } = labels(locale)
  const tool = page.locator(`[data-tool="${id}"]`)
  const input = (name: 'initial' | 'contribution' | 'rate' | 'years' | 'frequency') =>
    tool.getByRole('textbox', { name: t[name], exact: true })
  return {
    tool,
    initial: input('initial'),
    contribution: input('contribution'),
    rate: input('rate'),
    years: input('years'),
    frequency: input('frequency'),
    output: tool.getByRole('textbox', { name: t.report, exact: true }),
    calculate: tool.getByRole('button', { name: t.calculate, exact: true }),
    example: tool.getByRole('button', { name: workbench.example, exact: true }),
    clear: tool.getByRole('button', { name: workbench.clear, exact: true }),
  }
}

async function openFaq(page: Page, locale: Locale) {
  const { guide } = labels(locale)
  const question = page.getByRole('button', { name: guide.faq[0].question, exact: true })
  const answer = page.getByText(guide.faq[0].answer, { exact: true })
  await expect(question).toHaveAttribute('aria-expanded', 'false')
  await expect(answer).toBeHidden()
  await question.press('Enter')
  await expect(question).toHaveAttribute('aria-expanded', 'true')
  await expect(answer).toBeVisible()
}

test('desktop discovery, keyboard use, calculation, export and saved views', async ({ page }, info) => {
  const { guide, t, workbench } = labels('en')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const tools = visibleToolsConfig.find(group => group.id === 'developer')!.tools
  const categoryPage = Math.floor(tools.findIndex(tool => tool.id === id) / 36) + 1
  for (let i = 1; i < categoryPage; i++) await page.getByRole('button', { name: 'Next', exact: true }).click()
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  await search.fill('复利计算')
  const match = dialog.locator(`a[href="${route}"]`)
  await expect(match).toContainText(guide.name)
  await search.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  const { tool, initial, contribution, rate, years, frequency, output, calculate, example, clear } = controls(page, 'en')
  await expect(calculate).toBeInViewport({ ratio: 1 })
  await calculate.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.initial)
  await expect(initial).toBeFocused()
  await example.click()
  await expect(initial).toBeFocused()
  await initial.press('Tab')
  await expect(contribution).toBeFocused()
  await contribution.press('Tab')
  await expect(rate).toBeFocused()
  await rate.press('Tab')
  await expect(years).toBeFocused()
  await years.press('Tab')
  await expect(frequency).toBeFocused()
  await frequency.press('Tab')
  await expect(calculate).toBeFocused()
  await calculate.press('Enter')
  await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
  const report = await output.inputValue()
  const json = JSON.parse(report)
  expect(json).toMatchObject({ initial: '10000.00', contributionPerPeriod: '250.00', annualRatePercent: '6', years: 10, periodsPerYear: 12 })
  expect(json).toMatchObject({ finalBalance: '59163.83', totalContributed: '40000.00', totalInterest: '19163.83' })
  expect(json.schedule).toHaveLength(120)
  expect(json.schedule[0]).toEqual({ period: 1, contribution: '250.00', interest: '50.00', balance: '10300.00' })
  const table = tool.getByRole('table', { name: t.schedule })
  await expect(table.getByRole('rowheader')).toHaveCount(12)
  await expect(table.getByRole('rowheader').first()).toHaveText('1')
  await tool.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(table.getByRole('rowheader').first()).toHaveText('13')
  await expect(output).toHaveValue(report)
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('compound-interest.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)
  await rate.fill('100.0001')
  await calculate.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.rate)
  await expect(rate).toBeFocused()
  await example.click()
  await calculate.click()
  await openFaq(page, 'en')
  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(report)
  await page.screenshot({ path: info.outputPath('desktop-dark.png'), fullPage: true })
  await clear.click()
  await expect(initial).toBeFocused()
  for (const field of [initial, contribution, rate, years, frequency]) await expect(field).toHaveValue('')
  await expect(output).toHaveCount(0)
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
  expect(errors).toEqual([])
})

test.describe('mobile localization and RTL', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} search, calculation, error and FAQ`, async ({ page }, info) => {
      const { guide, t, workbench } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const width = ['ar', 'de', 'hi'].includes(locale) ? 320 : 390
      const scripts: string[] = []
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const asset = new URL(request.url()).pathname
        if (/^\/assets\/.*\.js$/.test(asset)) scripts.push(asset)
      })
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme: locale === 'ar' ? 'dark' : 'light' })
      await page.goto(prefix || '/')
      const search = page.getByTestId('tool-search')
      await expect(search).toBeInViewport()
      await search.fill(guide.name)
      const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name, exact: true })
      await expect(link).toHaveAttribute('href', `${prefix}${route}`)
      expect(scripts.filter(asset => asset.startsWith('/assets/messages-'))).toEqual([
        expect.stringMatching(`/messages-${locale}-`),
      ])
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(false)
      await link.click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(locale === 'ar' ? 'dark' : 'light'))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${route}`)
      const { tool, initial, contribution, rate, years, frequency, output, calculate, example } = controls(page, locale)
      await example.click()
      await calculate.click()
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(true)
      expect(JSON.parse(await output.inputValue())).toMatchObject({ initial: '10000.00', finalBalance: expect.any(String) })
      for (const field of [initial, contribution, rate, years, frequency, output]) await expect(field).toHaveAttribute('dir', 'ltr')
      await initial.fill('0')
      await contribution.fill('0')
      await calculate.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors.initial)
      await expect(initial).toBeFocused()
      await expect(initial).toHaveAttribute('aria-invalid', 'true')
      await expect(initial).toHaveAccessibleDescription(`${t.hints.initial} ${t.errors.initial}`)
      expect((await initial.boundingBox())!.y).toBeGreaterThanOrEqual((await page.getByRole('banner').boundingBox())!.height)
      if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png') })
      if (width === 320) {
        await initial.fill('1000000000')
        await contribution.fill('1000000000')
        await rate.fill('100')
        await years.fill('100')
        await frequency.fill('52')
        await calculate.click()
        await expect(output).toHaveCount(0)
        const exports = tool.getByRole('group', { name: t.report })
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          exports.getByRole('button', { name: workbench.download, exact: true }).click(),
        ])
        const largestReport = JSON.parse(readFileSync((await download.path())!, 'utf8'))
        expect(largestReport.schedule).toHaveLength(5200)
        expect(largestReport.finalBalance).toBe(largestReport.schedule.at(-1).balance)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      }
      await initial.fill(locale === 'ar' ? '١٠٠٠' : '1000')
      await contribution.fill(locale === 'ar' ? '٢٥' : '25')
      await rate.fill(locale === 'ar' ? '٦٫٥' : locale === 'de' ? '6,5' : '6.5')
      await years.fill(locale === 'ar' ? '٢' : '2')
      await frequency.fill(locale === 'ar' ? '١٢' : '12')
      await calculate.click()
      await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
      await openFaq(page, locale)
      expect(await page.locator('body').innerText()).not.toMatch(/(?:compoundInterest|tools\.compound-interest-calculator)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true })
      expect(errors).toEqual([])
    })
  }
})
