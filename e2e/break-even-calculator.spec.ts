import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'break-even-calculator'
const path = `/tools/${id}`
const selector = `[data-tool="${id}"]`
type Dictionary = typeof import('../src/i18n/messages/break-even-calculator-additions/en.json')
type Workbench = typeof import('../src/i18n/messages/core-additions/en.json')['workbench']

function labels(locale: Locale) {
  const { tools, breakEven } = JSON.parse(readFileSync(
    `src/i18n/messages/${id}-additions/${locale}.json`, 'utf8',
  )) as Dictionary
  const { workbench } = JSON.parse(readFileSync(
    `src/i18n/messages/core-additions/${locale}.json`, 'utf8',
  )) as { workbench: Workbench }
  return { guide: tools[id], t: breakEven, workbench }
}

test('desktop category, keyboard search, report export, exact edge cases and saved views', async ({ page }, info) => {
  const { t, workbench } = labels('en')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')

  const category = page.getByTestId('sidebar-category-developer')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await page.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developer = visibleToolsConfig.find(group => group.id === 'developer')!
  const position = developer.tools.findIndex(tool => tool.id === id)
  expect(position).toBeGreaterThan(7)
  for (let pageIndex = 0; pageIndex < Math.floor(position / 36); pageIndex++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(page.locator('main a[href="/tools/unit-price-comparator"]')).toBeVisible()

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${path}"]`)
  await search.fill('contribution margin')
  await expect(match).toBeVisible()
  await search.fill('保本销量')
  await expect(match).toBeVisible()
  await search.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Escape')
  await expect(dialog).toBeHidden()

  const tool = page.locator(selector)
  const fixed = tool.getByRole('textbox', { name: t.fixedCosts, exact: true })
  const selling = tool.getByRole('textbox', { name: t.sellingPrice, exact: true })
  const variable = tool.getByRole('textbox', { name: t.variableCost, exact: true })
  const target = tool.getByRole('textbox', { name: t.targetProfit, exact: true })
  const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
  const output = tool.getByRole('textbox', { name: t.report, exact: true })
  const status = tool.getByRole('status').first()
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(fixed).toBeFocused()
  await fixed.press('Enter')
  await expect(status).toHaveText(t.ready)
  const breakEven = tool.getByRole('heading', { name: t.threshold, exact: true }).locator('..')
  const profitTarget = tool.getByRole('heading', { name: t.goal, exact: true }).locator('..')
  await expect(breakEven.getByText('56', { exact: true })).toBeVisible()
  await expect(profitTarget.getByText('89', { exact: true })).toBeVisible()
  await expect(profitTarget.getByText('2,180.50', { exact: true })).toBeVisible()

  const json = await output.inputValue()
  expect(JSON.parse(json)).toEqual({
    fixedCosts: '850.00', sellingPrice: '24.50', variableCost: '9.20', contributionPerUnit: '15.30',
    breakEven: { minimumUnits: '56', revenue: '1372.00', profit: '6.80' },
    profitTarget: {
      targetProfit: '500.00', milestone: { minimumUnits: '89', revenue: '2180.50', profit: '511.70' },
    },
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('break-even.json')
  expect(readFileSync((await file.path())!, 'utf8')).toBe(json)

  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('en-desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(json)
  await page.screenshot({ path: info.outputPath('en-desktop-dark.png') })

  await fixed.fill('999999999999.99')
  await selling.fill('999999999999.99')
  await variable.fill('999999999999.98')
  await target.fill('')
  await expect(output).toHaveCount(0)
  await calculate.click()
  await expect(breakEven.getByText('99,999,999,999,998,000,000,000,000.01', { exact: true })).toBeVisible()
  await expect(profitTarget).toHaveCount(0)

  await selling.fill('24.5')
  await variable.fill('24.51')
  await calculate.click()
  await expect(tool.getByText('-0.01', { exact: true })).toBeVisible()
  await expect(breakEven.getByText(t.unreachable)).toBeVisible()
  expect(JSON.parse(await output.inputValue())).toMatchObject({ breakEven: null, profitTarget: null })
  await fixed.fill('0')
  await calculate.click()
  await expect(breakEven.getByText('0', { exact: true })).toBeVisible()

  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(fixed).toBeFocused()
  for (const field of [fixed, selling, variable, target]) await expect(field).toHaveValue('')
  await expect(status).toHaveText(t.empty)
  await calculate.click()
  await expect(fixed).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.amount)
  await expect(output).toHaveCount(0)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`).getByRole('link')).toHaveAttribute('href', `/zh${path}`)
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId(`tool-card-${id}`).getByRole('link')).toHaveAttribute('href', path)
  expect(errors).toEqual([])
})

test.describe('localized mobile catalog and calculation', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} search, calculation, field error and keyboard FAQ`, async ({ page }, info) => {
      const { guide, t, workbench } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const width = ['ar', 'de', 'hi'].includes(locale) ? 320 : 390
      const colorScheme = locale === 'ar' ? 'dark' : 'light'
      const dictionaries: string[] = []
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const dictionary = /\/assets\/messages-([a-z]+)-[\w-]+\.js$/.exec(new URL(request.url()).pathname)?.[1]
        if (dictionary) dictionaries.push(dictionary)
      })
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme })
      await page.goto(prefix || '/')
      const search = page.getByTestId('tool-search')
      await expect(search).toBeInViewport()
      await search.fill(guide.name)
      expect(dictionaries).toEqual([locale])
      const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name, exact: true })
      await expect(link).toHaveAttribute('href', `${prefix}${path}`)
      await link.click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)

      const tool = page.locator(selector)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      const selling = tool.getByRole('textbox', { name: t.sellingPrice, exact: true })
      const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
      const status = tool.getByRole('status').first()
      await tool.getByRole('button', { name: workbench.example, exact: true }).click()
      if (locale === 'ar') await selling.fill('٢٤٫٥٠')
      if (locale === 'hi') await selling.fill('२४,५०')
      await calculate.click()
      await expect(status).toHaveText(t.ready)
      const output = tool.getByRole('textbox', { name: t.report, exact: true })
      await expect(output).toHaveAttribute('dir', 'ltr')
      await expect(selling).toHaveAttribute('dir', 'ltr')
      expect(JSON.parse(await output.inputValue())).toMatchObject({
        contributionPerUnit: '15.30', breakEven: { minimumUnits: '56' }, profitTarget: { milestone: { minimumUnits: '89' } },
      })
      await selling.fill('0')
      await expect(output).toHaveCount(0)
      await calculate.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors.price)
      await expect(selling).toBeFocused()
      await expect(selling).toHaveAttribute('aria-invalid', 'true')
      await expect(selling).toHaveAccessibleDescription(`${t.errors.price} ${t.amountHint}`)
      if (locale === 'de') {
        await tool.getByRole('alert').evaluate(alert => alert.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await page.screenshot({ path: info.outputPath('de-mobile-error.png') })
      }
      await selling.fill('24.50')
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
      expect(await page.locator('body').innerText()).not.toMatch(/(?:breakEven|tools\.break-even-calculator)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      expect(errors).toEqual([])
      if (locale === 'ar' || locale === 'zh') {
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.screenshot({ path: info.outputPath(`${locale}-mobile-${colorScheme}.png`), fullPage: true })
      }
    })
  }
})
