import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'markup-margin-calculator'
const path = `/tools/${id}`
const selector = `[data-tool="${id}"]`
type Messages = typeof import('../src/i18n/messages/markup-margin-calculator-additions/en.json')
type CoreMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function labels(locale: Locale) {
  const { tools, markupMargin } = JSON.parse(readFileSync(
    `src/i18n/messages/${id}-additions/${locale}.json`, 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    `src/i18n/messages/core-additions/${locale}.json`, 'utf8',
  )) as CoreMessages
  return { guide: tools[id], t: markupMargin, workbench }
}

test('desktop catalog, keyboard search, pricing modes, exports and saved views', async ({ page }, info) => {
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
  const toolsInCategory = visibleToolsConfig.find(group => group.id === 'developer')!.tools
  const position = toolsInCategory.findIndex(tool => tool.id === id)
  expect(position).toBeGreaterThanOrEqual(8)
  for (let index = 0; index < Math.floor(position / 36); index++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link', { name: guide.name, exact: true })).toHaveAttribute('href', path)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${path}"]`)
  await search.fill('gross margin calculator')
  await expect(match).toBeVisible()
  await search.fill('毛利计算')
  await expect(match).toBeVisible()
  await search.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(page.locator('main a[href="/tools/break-even-calculator"]')).toBeVisible()

  const tool = page.locator(selector)
  const cost = tool.getByRole('textbox', { name: t.cost, exact: true })
  const basis = tool.getByRole('combobox', { name: t.basis, exact: true })
  const target = tool.getByRole('textbox', { name: t.markupRate, exact: true })
  const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
  const output = tool.getByRole('textbox', { name: t.report, exact: true })
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(cost).toHaveValue('80')
  await expect(cost).toBeFocused()
  await expect(target).toHaveValue('25')
  await cost.press('Enter')
  await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
  await expect(output).toHaveValue(/"sellingPrice": "100\.00"/)
  await expect(tool.locator('dd').first()).toHaveText('100.00')
  const exported = await output.inputValue()
  expect(JSON.parse(exported)).toEqual({
    method: 'price-from-cost', pricingBasis: 'markup', cost: '80.00', targetPercent: '25',
    sellingPrice: '100.00', grossProfit: '20.00', markupPercent: '25', grossMarginPercent: '20',
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exported)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('markup-margin.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(exported)

  await basis.selectOption('margin')
  await expect(tool.getByRole('textbox', { name: t.marginRate, exact: true })).toBeVisible()
  const marginTarget = tool.getByRole('textbox', { name: t.marginRate, exact: true })
  await marginTarget.fill('25')
  await calculate.click()
  await expect(output).toHaveValue(/"sellingPrice": "106\.67"/)
  await expect(output).toHaveValue(/"markupPercent": "33\.34"/)
  await marginTarget.fill('100')
  await expect(output).toHaveCount(0)
  await calculate.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.marginBelowHundred)
  await expect(marginTarget).toBeFocused()
  await expect(marginTarget).toHaveAttribute('aria-invalid', 'true')
  await marginTarget.fill('25')
  await calculate.click()

  const faq = page.getByRole('button', { name: guide.faq[0].question, exact: true })
  const answer = page.locator('[data-tool-help="answer"]').first()
  await expect(answer).toBeHidden()
  await faq.press('Enter')
  await expect(answer).toBeVisible()
  await expect(answer).toHaveText(guide.faq[0].answer)
  await expect.poll(() => answer.evaluate(element => {
    const content = element.closest<HTMLElement>('[data-slot="collapsible-content"]')!
    return content.clientHeight >= content.scrollHeight - 1
  })).toBe(true)

  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('en-desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(/"sellingPrice": "106\.67"/)
  await page.screenshot({ path: info.outputPath('en-desktop-dark.png') })

  await cost.fill('999999999999.99')
  await marginTarget.fill('99.99')
  await calculate.click()
  await expect(tool.locator('dd').nth(1)).toHaveText('9,998,999,999,999,900.01')
  await expect(output).toHaveValue(/"grossProfit": "9998999999999900\.01"/)
  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(cost).toBeFocused()
  await expect(cost).toHaveValue('')
  await expect(target).toHaveValue('')
  await expect(basis).toHaveValue('markup')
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
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${path}`)
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  expect(errors).toEqual([])
})

test.describe('mobile localization, validation and FAQ', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} search, pricing, errors and localized help`, async ({ page }, info) => {
      const { guide, t, workbench } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const width = ['ar', 'de', 'hi'].includes(locale) ? 320 : 390
      const colorScheme = locale === 'ar' ? 'dark' : 'light'
      const scriptRequests: string[] = []
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const pathname = new URL(request.url()).pathname
        if (/^\/assets\/.*\.js$/.test(pathname)) scriptRequests.push(pathname)
      })
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme })
      await page.goto(prefix || '/')
      const search = page.getByTestId('tool-search')
      await expect(search).toBeInViewport()
      await search.fill(guide.name)
      const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name, exact: true })
      await expect(link).toHaveAttribute('href', `${prefix}${path}`)
      expect(scriptRequests.filter(asset => asset.startsWith('/assets/messages-'))).toEqual([
        expect.stringMatching(`/messages-${locale}-`),
      ])
      expect(scriptRequests.filter(asset => asset.startsWith('/assets/page-'))).toEqual([])
      await link.click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)

      const tool = page.locator(selector)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      expect(scriptRequests.some(asset => asset.startsWith('/assets/page-'))).toBe(true)
      const cost = tool.getByRole('textbox', { name: t.cost, exact: true })
      const basis = tool.getByRole('combobox', { name: t.basis, exact: true })
      const target = tool.getByRole('textbox', { name: t.markupRate, exact: true })
      const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
      const output = tool.getByRole('textbox', { name: t.report, exact: true })
      await tool.getByRole('button', { name: workbench.example, exact: true }).click()
      if (locale === 'ar') await cost.fill('٨٠٫٠٠')
      if (locale === 'hi') await cost.fill('८०')
      await calculate.click()
      await expect(output).toHaveValue(/"sellingPrice": "100\.00"/)
      await expect(cost).toHaveAttribute('dir', 'ltr')
      await expect(output).toHaveAttribute('dir', 'ltr')
      await target.fill('100000')
      await expect(output).toHaveCount(0)
      await calculate.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors.invalidPercent)
      await expect(target).toBeFocused()
      await expect(target).toHaveAttribute('aria-invalid', 'true')
      await target.fill('25')
      await basis.selectOption('margin')
      const marginTarget = tool.getByRole('textbox', { name: t.marginRate, exact: true })
      await marginTarget.fill('100')
      await calculate.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors.marginBelowHundred)
      await expect(marginTarget).toBeFocused()
      await expect(marginTarget).toHaveAccessibleDescription(`${t.errors.marginBelowHundred} ${t.marginHint}`)
      if (locale === 'de') {
        const alert = tool.getByRole('alert')
        await alert.evaluate(element => element.scrollIntoView({ block: 'center' }))
        await page.screenshot({ path: info.outputPath('de-mobile-error.png') })
      }
      await marginTarget.fill('25')
      await calculate.click()
      await expect(output).toHaveValue(/"sellingPrice": "106\.67"/)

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
      expect(await page.locator('body').innerText()).not.toMatch(/(?:markupMargin|tools\.markup-margin-calculator)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-${colorScheme}.png`), fullPage: true })
      expect(errors).toEqual([])
    })
  }
})
