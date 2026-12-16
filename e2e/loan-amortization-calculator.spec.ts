import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'loan-amortization-calculator'
const path = `/tools/${id}`
const selector = `[data-tool="${id}"]`
type Dictionary = typeof import('../src/i18n/messages/loan-amortization-calculator-additions/en.json')
type Workbench = typeof import('../src/i18n/messages/core-additions/en.json')['workbench']

function labels(locale: Locale) {
  const { tools, loanAmortization } = JSON.parse(readFileSync(
    `src/i18n/messages/${id}-additions/${locale}.json`, 'utf8',
  )) as Dictionary
  const { workbench } = JSON.parse(readFileSync(
    `src/i18n/messages/core-additions/${locale}.json`, 'utf8',
  )) as { workbench: Workbench }
  return { guide: tools[id], t: loanAmortization, workbench }
}

test('desktop discovery, keyboard calculation, complete CSV and saved catalog views', async ({ page }, info) => {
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
  for (let index = 0; index < Math.floor(position / 36); index++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${path}"]`)
  await search.fill('mortgage')
  await expect(match).toBeVisible()
  await search.fill('等额本息')
  await expect(match).toBeVisible()
  await search.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)

  const tool = page.locator(selector)
  const principal = tool.getByRole('textbox', { name: t.principal, exact: true })
  const rate = tool.getByRole('textbox', { name: t.annualRate, exact: true })
  const term = tool.getByRole('textbox', { name: t.term, exact: true })
  const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
  const csv = tool.getByRole('textbox', { name: t.csv, exact: true })
  const table = tool.getByRole('table', { name: t.schedule, exact: true })
  const rows = table.locator('tbody tr')
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(principal).toBeFocused()
  await principal.press('Enter')
  await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
  await expect(tool.locator('dd')).toHaveText(['531.85', '764.37', '12,764.37', '24'])
  await expect(rows).toHaveCount(12)
  await expect(rows.first().locator('th, td')).toHaveText(['1', '531.85', '471.85', '60.00', '11,528.15'])
  const next = tool.getByRole('button', { name: 'Next', exact: true })
  await next.press('Enter')
  await expect(next).toBeDisabled()
  await expect(rows.last().locator('th, td')).toHaveText(['24', '531.82', '529.17', '2.65', '0.00'])
  await tool.getByRole('button', { name: 'Previous', exact: true }).press('Enter')
  await expect(rows.first().getByRole('rowheader')).toHaveText('1')

  const exported = await csv.inputValue()
  const lines = exported.split('\n')
  expect(lines).toHaveLength(25)
  expect(lines[0]).toBe('month,payment,principal,interest,balance')
  expect(lines[13]).toBe('13,531.85,500.95,30.90,5678.53')
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exported)
  const download = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('loan-amortization.csv')
  expect(readFileSync((await file.path())!, 'utf8')).toBe(exported)

  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('en-desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(csv).toHaveValue(exported)
  await page.screenshot({ path: info.outputPath('en-desktop-dark.png') })

  await rate.fill('100.0001')
  await expect(csv).toHaveCount(0)
  await calculate.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.annualRate)
  await expect(rate).toBeFocused()
  await principal.fill('0.01')
  await rate.fill('0')
  await term.fill('600')
  await calculate.click()
  await expect(rows).toHaveCount(1)
  await expect(rows.first().locator('th, td')).toHaveText(['1', '0.01', '0.01', '0.00', '0.00'])
  await expect(next).toHaveCount(0)
  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(principal).toBeFocused()
  for (const input of [principal, rate, term]) await expect(input).toHaveValue('')
  await expect(tool.getByText(t.empty, { exact: true })).toBeVisible()
  await calculate.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.principal)

  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${path}`)
  await page.getByTestId('view-recent').click()
  await expect(card).toBeVisible()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  expect(errors).toEqual([])
})

test.describe('mobile localized repayment and FAQ', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} search, estimate, invalid term and FAQ`, async ({ page }, info) => {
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
      expect(scripts.filter(asset => asset.includes('/messages-'))).toEqual([expect.stringMatching(`/messages-${locale}-`)])
      expect(scripts.filter(asset => asset.includes('/page-'))).toEqual([])
      await link.click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)

      const tool = page.locator(selector)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      expect(scripts.some(asset => asset.includes('/page-'))).toBe(true)
      const term = tool.getByRole('textbox', { name: t.term, exact: true })
      const rate = tool.getByRole('textbox', { name: t.annualRate, exact: true })
      const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
      const csv = tool.getByRole('textbox', { name: t.csv, exact: true })
      await tool.getByRole('button', { name: workbench.example, exact: true }).click()
      if (locale === 'ar') await rate.fill('٦٫٠٠')
      if (locale === 'hi') await term.fill('२४')
      await calculate.click()
      await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
      await expect(csv).toHaveValue(/24,531\.82,529\.17,2\.65,0\.00$/)
      await expect(csv).toHaveAttribute('dir', 'ltr')
      await expect(rate).toHaveAttribute('dir', 'ltr')
      await expect(tool.getByRole('table').locator('tbody tr')).toHaveCount(12)

      await term.fill('601')
      await expect(csv).toHaveCount(0)
      await calculate.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors.term)
      await expect(term).toBeFocused()
      await expect(term).toHaveAttribute('aria-invalid', 'true')
      await expect(term).toHaveAccessibleDescription(`${t.errors.term} ${t.formatHint}`)
      if (locale === 'de') {
        await tool.getByRole('alert').evaluate(element => element.scrollIntoView({ block: 'center' }))
        await page.screenshot({ path: info.outputPath('de-mobile-error.png') })
      }
      await term.fill('24')
      await calculate.click()
      await expect(csv).toBeVisible()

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
      expect(await page.locator('body').innerText()).not.toMatch(/(?:loanAmortization|tools\.loan-amortization-calculator)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      expect(errors).toEqual([])
      if (locale === 'ar' || locale === 'zh') {
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.screenshot({ path: info.outputPath(`${locale}-mobile-${colorScheme}.png`), fullPage: true })
      }
      if (locale === 'ar') {
        const region = tool.getByRole('region', { name: t.schedule, exact: true })
        expect(await region.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        await tool.getByRole('textbox', { name: t.principal, exact: true }).fill('999999999.99')
        await term.fill('600')
        await calculate.click()
        await expect(csv).toHaveValue(/\n600,.*0\.00$/)
        expect(await region.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true)
        await region.press('ArrowLeft')
        await expect.poll(() => region.evaluate(element => element.scrollLeft)).toBeLessThan(0)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      }
    })
  }
})
