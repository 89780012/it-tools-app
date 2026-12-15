import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'sla-availability-calculator'
const path = `/tools/${id}`
const selector = `[data-tool="${id}"]`
type Dictionary = typeof import('../src/i18n/messages/sla-availability-calculator-additions/en.json')
type Workbench = typeof import('../src/i18n/messages/core-additions/en.json')['workbench']

function labels(locale: Locale) {
  const { tools, slaAvailability } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Dictionary
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as { workbench: Workbench }
  return { guide: tools[id], t: slaAvailability, workbench }
}

test('desktop category and keyboard search, budget export, exact comparison and saved views', async ({ page }, info) => {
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
  const index = developer.tools.findIndex(tool => tool.id === id)
  expect(index).toBeGreaterThanOrEqual(8)
  for (let number = 0; number < Math.floor(index / 36); number++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(page.locator('main a[href="/tools/date-duration-calculator"]')).toBeVisible()

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${path}"]`)
  await search.fill('downtime budget')
  await expect(match).toBeVisible()
  await search.fill('停机预算')
  await expect(match).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  const tool = page.locator(selector)
  const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
  const period = tool.getByRole('textbox', { name: t.period, exact: true })
  const target = tool.getByRole('textbox', { name: t.target, exact: true })
  const downtime = tool.getByRole('textbox', { name: t.downtime, exact: true })
  const output = tool.getByRole('textbox', { name: t.report, exact: true })
  const status = tool.getByRole('status').first()
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(period).toBeFocused()
  await calculate.press('Enter')
  await expect(status).toHaveText(t.missed)
  await expect(tool.getByText('43 min', { exact: true })).toBeVisible()
  await expect(tool.getByText('12 sec', { exact: true })).toBeVisible()
  const json = await output.inputValue()
  expect(JSON.parse(json)).toEqual({
    periodSeconds: '2592000', targetPercent: '99.9', allowedDowntimeSeconds: '2592',
    actual: { downtimeSeconds: '3000', availabilityPercentRounded: '99.884259', remainingBudgetSeconds: '-408', meetsTarget: false },
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('sla-availability.json')
  expect(readFileSync((await file.path())!, 'utf8')).toBe(json)

  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('en-desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(json)
  await page.screenshot({ path: info.outputPath('en-desktop-dark.png') })

  await tool.getByRole('combobox', { name: t.downtimeUnit }).selectOption('second')
  await downtime.fill('2592.001')
  await calculate.click()
  await expect(status).toHaveText(t.missed)
  expect(JSON.parse(await output.inputValue()).actual).toMatchObject({ availabilityPercentRounded: '99.9', remainingBudgetSeconds: '-0.001' })
  await downtime.fill('2592')
  await calculate.click()
  await expect(status).toHaveText(t.met)
  expect(JSON.parse(await output.inputValue()).actual).toMatchObject({ remainingBudgetSeconds: '0', meetsTarget: true })
  await downtime.fill('')
  await calculate.click()
  await expect(status).toHaveText(t.planned)
  expect(JSON.parse(await output.inputValue()).actual).toBeNull()

  await period.fill('0.001')
  await tool.getByRole('combobox', { name: t.periodUnit }).selectOption('second')
  await target.fill('99.999999')
  await calculate.click()
  await expect(tool.getByText('0.00000000001 sec', { exact: true })).toBeVisible()
  await target.fill('100.1')
  await expect(output).toHaveCount(0)
  await calculate.click()
  await expect(target).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.target)

  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(period).toBeFocused()
  await expect(period).toHaveValue('')
  await expect(target).toHaveValue('')
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await expect(status).toHaveText(t.empty)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId(`tool-card-${id}`).getByRole('link')).toHaveAttribute('href', `/zh${path}`)
  expect(errors).toEqual([])
})

test.describe('localized mobile catalog and tool', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} search, calculation, out-of-range error and expandable FAQ`, async ({ page }, info) => {
      const { guide, t, workbench } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const colorScheme = locale === 'ar' ? 'dark' : 'light'
      const width = ['ar', 'de', 'pt'].includes(locale) ? 320 : 390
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
      const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name })
      await expect(link).toHaveAttribute('href', `${prefix}${path}`)
      await link.click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)

      const tool = page.locator(selector)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      await expect(tool.getByRole('combobox', { name: t.periodUnit }).locator('option')).toHaveText(Object.values(t.units))
      const target = tool.getByRole('textbox', { name: t.target, exact: true })
      const downtime = tool.getByRole('textbox', { name: t.downtime, exact: true })
      const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
      await tool.getByRole('button', { name: workbench.example, exact: true }).click()
      if (locale === 'ar') await target.fill('٩٩٫٩')
      if (locale === 'hi') await target.fill('९९,९')
      await calculate.click()
      await expect(tool.getByRole('status').first()).toHaveText(t.missed)
      const output = tool.getByRole('textbox', { name: t.report, exact: true })
      await expect(output).toHaveAttribute('dir', 'ltr')
      expect(JSON.parse(await output.inputValue())).toMatchObject({ targetPercent: '99.9', allowedDowntimeSeconds: '2592' })

      await downtime.fill('43200.001')
      await expect(output).toHaveCount(0)
      await calculate.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors.downtimeLimit)
      await expect(downtime).toBeFocused()
      await expect(downtime).toHaveAttribute('aria-invalid', 'true')
      await expect(downtime).toHaveAccessibleDescription(`${t.errors.downtimeLimit} ${t.downtimeHint}`)
      if (width === 320) {
        const inputBounds = await downtime.boundingBox()
        const unitBounds = await tool.getByRole('combobox', { name: t.downtimeUnit }).boundingBox()
        expect(unitBounds!.y).toBeGreaterThan(inputBounds!.y + inputBounds!.height)
        expect(unitBounds!.width).toBe(inputBounds!.width)
      }
      if (locale === 'de') {
        await tool.getByRole('alert').evaluate(alert => alert.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await page.screenshot({ path: info.outputPath('de-mobile-error.png') })
      }
      await downtime.fill('0')
      await calculate.click()
      await expect(tool.getByRole('status').first()).toHaveText(t.met)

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
      expect(await page.locator('body').innerText()).not.toMatch(/(?:slaAvailability|tools\.sla-availability-calculator)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      expect(errors).toEqual([])
      if (locale === 'ar' || locale === 'zh') {
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.screenshot({ path: info.outputPath(`${locale}-mobile-${colorScheme}.png`), fullPage: true })
      }
    })
  }
})
