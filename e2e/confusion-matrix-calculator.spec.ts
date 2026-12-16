import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'confusion-matrix-calculator'
const path = `/tools/${id}`
const toolSelector = `[data-tool="${id}"]`
type Messages = typeof import('../src/i18n/messages/confusion-matrix-calculator-additions/en.json')
type CoreMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function labels(locale: Locale) {
  const { tools, confusionMatrix } = JSON.parse(readFileSync(
    `src/i18n/messages/${id}-additions/${locale}.json`, 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    `src/i18n/messages/core-additions/${locale}.json`, 'utf8',
  )) as CoreMessages
  return { guide: tools[id], t: confusionMatrix, workbench }
}

test('desktop category and keyboard discovery, exact report export and saved views', async ({ page }, info) => {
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
  const search = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${path}"]`)
  await search.fill('balanced accuracy')
  await expect(match).toBeVisible()
  await search.fill('二分类混淆矩阵')
  await expect(match).toBeVisible()
  await search.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(page.locator('main a[href="/tools/csv-pivot-table"]')).toBeVisible()

  const tool = page.locator(toolSelector)
  const truePositive = tool.getByRole('textbox', { name: t.counts.truePositive, exact: true })
  const falsePositive = tool.getByRole('textbox', { name: t.counts.falsePositive, exact: true })
  const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
  const output = tool.getByRole('textbox', { name: t.report, exact: true })
  const matrix = tool.getByRole('table', { name: t.matrix, exact: true })
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(truePositive).toBeFocused()
  await truePositive.press('Enter')
  await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
  await expect(matrix.getByRole('columnheader')).toHaveText([t.predictedPositive, t.predictedNegative, t.total])
  await expect(matrix.getByRole('rowheader')).toHaveText([t.actualPositive, t.actualNegative, t.total])
  await expect(matrix.locator('tbody td')).toHaveText(['42', '8', '50', '18', '132', '150', '60', '140', '200'])
  await expect(tool.locator('dd')).toHaveText(['87%', '70%', '84%', '88%', '76.36%', '86%'])
  const exported = await output.inputValue()
  expect(JSON.parse(exported)).toEqual({
    counts: { truePositive: 42, falseNegative: 8, falsePositive: 18, trueNegative: 132 },
    totals: { actualPositive: 50, actualNegative: 150, predictedPositive: 60, predictedNegative: 140, samples: 200 },
    metrics: { accuracy: 0.87, precision: 0.7, recall: 0.84, specificity: 0.88, f1: 84 / 110, balancedAccuracy: 0.86 },
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exported)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('confusion-matrix.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(exported)

  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('en-desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(exported)
  await page.screenshot({ path: info.outputPath('en-desktop-dark.png') })

  await falsePositive.fill('-1')
  await expect(output).toHaveCount(0)
  await calculate.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.invalidCount)
  await expect(falsePositive).toBeFocused()
  const fields = Object.values(t.counts).map(name => tool.getByRole('textbox', { name, exact: true }))
  for (const field of fields) await field.fill('0')
  await calculate.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.emptyMatrix)
  await expect(truePositive).toBeFocused()
  await tool.getByRole('textbox', { name: t.counts.trueNegative, exact: true }).fill('1')
  await calculate.click()
  await expect(tool.getByText(t.undefinedMetric, { exact: true })).toHaveCount(4)
  expect(JSON.parse(await output.inputValue()).metrics).toEqual({
    accuracy: 1, precision: null, recall: null, specificity: 1, f1: null, balancedAccuracy: null,
  })
  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(truePositive).toBeFocused()
  for (const field of fields) await expect(field).toHaveValue('')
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

test.describe('mobile localization and FAQ', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} search, matrix calculation, validation and FAQ`, async ({ page }, info) => {
      const { guide, t, workbench } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const width = ['ar', 'de', 'hi'].includes(locale) ? 320 : 390
      const colorScheme = locale === 'ar' ? 'dark' : 'light'
      const scripts: string[] = []
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const pathname = new URL(request.url()).pathname
        if (/^\/assets\/.*\.js$/.test(pathname)) scripts.push(pathname)
      })
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme })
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
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)

      const tool = page.locator(toolSelector)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(true)
      const truePositive = tool.getByRole('textbox', { name: t.counts.truePositive, exact: true })
      const falseNegative = tool.getByRole('textbox', { name: t.counts.falseNegative, exact: true })
      const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
      const output = tool.getByRole('textbox', { name: t.report, exact: true })
      await tool.getByRole('button', { name: workbench.example, exact: true }).click()
      if (locale === 'ar') await truePositive.fill('٤٢')
      if (locale === 'hi') await falseNegative.fill('८')
      await calculate.click()
      await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
      await expect(tool.getByRole('table', { name: t.matrix, exact: true }).getByRole('row')).toHaveCount(4)
      const expectedMetric = await page.evaluate(language =>
        new Intl.NumberFormat(language, { style: 'percent' }).format(0.87), locale)
      await expect(tool.locator('dd').first()).toHaveText(expectedMetric)
      await expect(output).toHaveValue(/"samples": 200/)
      await expect(output).toHaveAttribute('dir', 'ltr')
      await expect(truePositive).toHaveAttribute('dir', 'ltr')

      await falseNegative.fill('1000000001')
      await expect(output).toHaveCount(0)
      await calculate.click()
      const alert = tool.getByRole('alert')
      await expect(alert).toHaveText(t.errors.invalidCount)
      await expect(falseNegative).toBeFocused()
      await expect(falseNegative).toHaveAttribute('aria-invalid', 'true')
      await expect(falseNegative).toHaveAccessibleDescription(`${t.errors.invalidCount} ${t.countHint}`)
      if (locale === 'de') {
        await alert.evaluate(element => element.scrollIntoView({ block: 'center' }))
        await page.screenshot({ path: info.outputPath('de-mobile-error.png') })
      }
      await falseNegative.fill('8')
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
      expect(await page.locator('body').innerText()).not.toMatch(/(?:confusionMatrix|tools\.confusion-matrix-calculator)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      expect(errors).toEqual([])
      if (locale === 'ar' || locale === 'zh') {
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.screenshot({ path: info.outputPath(`${locale}-mobile-${colorScheme}.png`), fullPage: true })
      }
      if (locale === 'ar') {
        const region = tool.getByRole('region', { name: t.matrix, exact: true })
        const hasOverflow = () => region.evaluate(element => element.scrollWidth > element.clientWidth + 1)
        expect(await hasOverflow()).toBe(false)
        for (const name of Object.values(t.counts)) {
          await tool.getByRole('textbox', { name, exact: true }).fill('١٠٠٠٠٠٠٠٠٠')
        }
        await calculate.click()
        await expect(output).toHaveValue(/"samples": 4000000000/)
        expect(await hasOverflow()).toBe(true)
        await region.press('ArrowLeft')
        await expect.poll(() => region.evaluate(element => element.scrollLeft)).toBeLessThan(0)
        const total = region.getByRole('row').last().getByRole('cell').last()
        await total.scrollIntoViewIfNeeded()
        const expectedTotal = await page.evaluate(language => new Intl.NumberFormat(language).format(4e9), locale)
        await expect(total).toHaveText(expectedTotal)
        expect(await total.locator('bdi').evaluate(element => element.getClientRects().length)).toBe(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        await region.screenshot({ path: info.outputPath('ar-mobile-maximum-counts.png') })
      }
    })
  }
})
