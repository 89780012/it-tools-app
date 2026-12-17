import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'ab-test-sample-size-calculator'
const path = `/tools/${id}`
const selector = `[data-tool="${id}"]`
const localizedTargets: Partial<Record<Locale, string>> = { ar: '١٢٫٠٠', hi: '१२.००', de: '12,00' }
type Messages = typeof import('../src/i18n/messages/ab-test-sample-size-calculator-additions/en.json')
type CoreMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function labels(locale: Locale) {
  const { tools, abTestSampleSize } = JSON.parse(readFileSync(
    `src/i18n/messages/${id}-additions/${locale}.json`, 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    `src/i18n/messages/core-additions/${locale}.json`, 'utf8',
  )) as CoreMessages
  return { guide: tools[id], t: abTestSampleSize, workbench }
}

test('desktop category and keyboard discovery, export, experimental settings and saved views', async ({ page }, info) => {
  const { t, workbench } = labels('en')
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
  const position = visibleToolsConfig.find(group => group.id === 'developer')!.tools.findIndex(tool => tool.id === id)
  expect(position).toBeGreaterThanOrEqual(8)
  for (let index = 0; index < Math.floor(position / 36); index++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const query = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${path}"]`)
  await query.fill('minimum detectable effect')
  await expect(match).toBeVisible()
  await query.fill('AB 实验')
  await expect(match).toBeVisible()
  await query.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)

  const tool = page.locator(selector)
  const baseline = tool.getByRole('textbox', { name: t.baseline, exact: true })
  const target = tool.getByRole('textbox', { name: t.target, exact: true })
  const confidence = tool.getByRole('combobox', { name: t.confidence, exact: true })
  const power = tool.getByRole('combobox', { name: t.power, exact: true })
  const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
  const output = tool.getByRole('textbox', { name: t.report, exact: true })
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(baseline).toBeFocused()
  await baseline.press('Enter')
  await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
  await expect(tool.locator('dd')).toHaveText(['3,841', '7,682', '+2', '+20%'])
  const exported = await output.inputValue()
  expect(JSON.parse(exported)).toEqual({
    method: 'two-sided-normal-approximation-equal-allocation',
    baselineRatePercent: 10, targetRatePercent: 12, confidenceLevelPercent: 95, powerPercent: 80,
    changePercentagePoints: 2, relativeChangePercent: 20, sampleSizePerGroup: 3841,
    totalSampleSize: 7682, lowExpectedCount: false,
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exported)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('ab-test-sample-size.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(exported)

  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('en-desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(exported)
  await page.screenshot({ path: info.outputPath('en-desktop-dark.png') })

  await confidence.selectOption('99')
  await power.selectOption('95')
  await expect(output).toHaveCount(0)
  await calculate.click()
  await expect(tool.locator('dd')).toHaveText(['8,717', '17,434', '+2', '+20%'])
  await target.fill('10.00')
  await expect(output).toHaveCount(0)
  await target.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(t.errors.equalRates)
  await expect(target).toBeFocused()
  await expect(target).toHaveAttribute('aria-invalid', 'true')
  await baseline.fill('0.01')
  await target.fill('99.99')
  await calculate.click()
  await expect(tool.getByText(t.warning, { exact: true })).toBeVisible()
  await expect(output).toHaveValue(/"lowExpectedCount": true/)
  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(baseline).toBeFocused()
  await expect(baseline).toHaveValue('')
  await expect(target).toHaveValue('')
  await expect(confidence).toHaveValue('95')
  await expect(power).toHaveValue('80')
  await expect(tool.getByText(t.empty, { exact: true })).toBeVisible()
  await expect(output).toHaveCount(0)

  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${path}`)
  await page.getByTestId('view-recent').click()
  await expect(card).toBeVisible()
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  expect(errors).toEqual([])
})

test.describe('mobile localized search and calculation', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} local search, validation and FAQ`, async ({ page }, info) => {
      const { guide, t, workbench } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const width = ['ar', 'de', 'fr', 'hi', 'it'].includes(locale) ? 320 : 390
      const theme = locale === 'ar' ? 'dark' : 'light'
      const scripts: string[] = []
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const asset = new URL(request.url()).pathname
        if (asset.startsWith('/assets/') && asset.endsWith('.js')) scripts.push(asset)
      })
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme: theme })
      await page.goto(prefix || '/')
      const search = page.getByTestId('tool-search')
      await expect(search).toBeInViewport()
      await search.fill(guide.name)
      const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name, exact: true })
      await expect(link).toHaveAttribute('href', `${prefix}${path}`)
      expect(scripts.filter(asset => asset.startsWith('/assets/messages-'))).toEqual([
        expect.stringMatching(`/messages-${locale}-`),
      ])
      expect(scripts.filter(asset => asset.startsWith('/assets/page-'))).toEqual([])
      await link.click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(theme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)

      const tool = page.locator(selector)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(true)
      const baseline = tool.getByRole('textbox', { name: t.baseline, exact: true })
      const target = tool.getByRole('textbox', { name: t.target, exact: true })
      const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
      const output = tool.getByRole('textbox', { name: t.report, exact: true })
      await tool.getByRole('button', { name: workbench.example, exact: true }).click()
      const localizedTarget = localizedTargets[locale] ?? '12'
      await target.fill(localizedTarget)
      await calculate.click()
      await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
      const localizedSize = await page.evaluate(language => new Intl.NumberFormat(language).format(3841), locale)
      await expect(tool.locator('dd').first()).toHaveText(localizedSize)
      await expect(output).toHaveValue(/"totalSampleSize": 7682/)
      await expect(output).toHaveAttribute('dir', 'ltr')
      await expect(target).toHaveAttribute('dir', 'ltr')

      await target.fill('100')
      await expect(output).toHaveCount(0)
      await calculate.click()
      const alert = tool.getByRole('alert')
      await expect(alert).toHaveText(t.errors.invalidRate)
      await expect(target).toBeFocused()
      await expect(target).toHaveAttribute('aria-invalid', 'true')
      await expect(target).toHaveAccessibleDescription(`${t.errors.invalidRate} ${t.rateHint}`)
      if (locale === 'de') {
        await alert.evaluate(element => element.scrollIntoView({ block: 'center' }))
        await page.screenshot({ path: info.outputPath('de-mobile-error.png') })
      }
      await target.fill(localizedTarget)
      await calculate.click()
      await expect(output).toBeVisible()

      await expect(page.locator('[data-tool-help="introduction"]')).toHaveText(guide.introduction)
      await expect(page.locator('[data-tool-help="step"]')).toHaveText(guide.usage)
      const faq = page.getByRole('button', { name: guide.faq[0].question, exact: true })
      const answer = page.locator('[data-tool-help="answer"]').first()
      await expect(answer).toBeHidden()
      await faq.press('Enter')
      await expect(faq).toHaveAttribute('aria-expanded', 'true')
      await expect(answer).toBeVisible()
      await expect(answer).toHaveText(guide.faq[0].answer)
      await expect.poll(() => answer.evaluate(element => {
        const content = element.closest<HTMLElement>('[data-slot="collapsible-content"]')!
        return content.clientHeight >= content.scrollHeight - 1
      })).toBe(true)
      expect(await page.locator('body').innerText()).not.toMatch(/(?:abTestSampleSize|tools\.ab-test-sample-size-calculator)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      if (locale === 'fr') {
        const relatedAction = page.locator('main a[href="/fr/tools/descriptive-statistics"]')
          .getByText('Utiliser maintenant', { exact: true })
        await expect(relatedAction).toBeVisible()
        expect(await relatedAction.evaluate(action => {
          const row = action.parentElement!.getBoundingClientRect()
          const bounds = action.getBoundingClientRect()
          return bounds.left >= row.left - 1 && bounds.right <= row.right + 1
        })).toBe(true)
      }
      if (['ar', 'zh', 'fr'].includes(locale)) {
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.screenshot({ path: info.outputPath(`${locale}-mobile-${theme}.png`), fullPage: true })
      }
      if (locale === 'ar') {
        await baseline.fill('٤٩٫٩٩')
        await target.fill('٥٠')
        await tool.getByRole('combobox', { name: t.confidence, exact: true }).selectOption('99')
        await tool.getByRole('combobox', { name: t.power, exact: true }).selectOption('95')
        await calculate.click()
        await expect(output).toHaveValue(/"totalSampleSize": 1781416416/)
        const total = tool.locator('dd').nth(1)
        expect(await total.locator('bdi').evaluate(element => element.getClientRects().length)).toBe(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        await tool.locator('dl').screenshot({ path: info.outputPath('ar-mobile-large-estimate.png') })
      }
      expect(errors).toEqual([])
    })
  }
})
