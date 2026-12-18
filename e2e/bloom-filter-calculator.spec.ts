import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'bloom-filter-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/bloom-filter-calculator-additions/en.json')
type CoreMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function labels(locale: Locale) {
  const { tools, bloomFilter } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Messages
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as CoreMessages
  return { guide: tools[id], t: bloomFilter, workbench }
}

function controls(page: Page, locale: Locale) {
  const { t, workbench } = labels(locale)
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool,
    items: tool.getByRole('textbox', { name: t.items, exact: true }),
    target: tool.getByRole('textbox', { name: t.target, exact: true }),
    output: tool.getByRole('textbox', { name: t.report, exact: true }),
    calculate: tool.getByRole('button', { name: t.calculate, exact: true }),
    example: tool.getByRole('button', { name: workbench.example, exact: true }),
    clear: tool.getByRole('button', { name: workbench.clear, exact: true }),
  }
}

async function openFaq(page: Page, locale: Locale) {
  const item = labels(locale).guide.faq[0]
  const question = page.getByRole('button', { name: item.question, exact: true })
  const answer = page.getByText(item.answer, { exact: true })
  await expect(question).toHaveAttribute('aria-expanded', 'false')
  await expect(answer).toBeHidden()
  await question.press('Enter')
  await expect(question).toHaveAttribute('aria-expanded', 'true')
  await expect(answer).toBeVisible()
  await expect.poll(() => answer.evaluate(element => {
    const content = element.closest<HTMLElement>('[data-slot="collapsible-content"]')!
    return content.clientHeight >= content.scrollHeight - 1
  })).toBe(true)
}

test('desktop category, keyboard search, sizing, exports and saved views', async ({ page }, info) => {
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
  const developerTools = visibleToolsConfig.find(group => group.id === 'developer')!.tools
  const categoryPage = Math.floor(developerTools.findIndex(tool => tool.id === id) / 36) + 1
  for (let i = 1; i < categoryPage; i++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link', { name: guide.name, exact: true })).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${route}"]`)
  await search.fill('布隆过滤器')
  await expect(match).toContainText(guide.name)
  await search.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

  const { tool, items, target, output, calculate, example, clear } = controls(page, 'en')
  await calculate.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.items)
  await expect(items).toBeFocused()
  await example.click()
  await expect(items).toBeFocused()
  await items.press('Tab')
  await expect(target).toBeFocused()
  await target.press('Tab')
  await expect(calculate).toBeFocused()
  await calculate.press('Enter')
  await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
  await expect(tool.getByText('1,199,120', { exact: true })).toBeVisible()
  const report = await output.inputValue()
  expect(JSON.parse(report)).toMatchObject({ expectedDistinctItems: 1000000, targetFalsePositivePercent: 1, byteCount: 1199120, hashCount: 7 })

  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('bloom-filter-sizing.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)

  await target.fill('100')
  await expect(output).toHaveCount(0)
  await calculate.click()
  await expect(target).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.target)
  await items.fill('2')
  await target.fill('20')
  await calculate.click()
  expect(JSON.parse(await output.inputValue())).toMatchObject({ byteCount: 1, bitCount: 8, hashCount: 2 })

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
  await expect(items).toBeFocused()
  await expect(items).toHaveValue('')
  await expect(target).toHaveValue('')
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
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  expect(errors).toEqual([])
})

test.describe('mobile localization', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} discovery, sizing, localized errors and FAQ`, async ({ page }, info) => {
      const { guide, t } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const width = ['ar', 'de', 'hi'].includes(locale) ? 320 : 390
      const colorScheme = locale === 'ar' ? 'dark' : 'light'
      const scripts: string[] = []
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const asset = new URL(request.url()).pathname
        if (/^\/assets\/.*\.js$/.test(asset)) scripts.push(asset)
      })
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme })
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
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${route}`)

      const { tool, items, target, output, calculate, example } = controls(page, locale)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(true)
      await example.click()
      await calculate.click()
      expect(JSON.parse(await output.inputValue())).toMatchObject({ byteCount: 1199120, hashCount: 7 })
      for (const field of [items, target, output]) await expect(field).toHaveAttribute('dir', 'ltr')

      await items.fill('0')
      await expect(output).toHaveCount(0)
      await calculate.click()
      const alert = tool.getByRole('alert')
      await expect(alert).toHaveText(t.errors.items)
      await expect(items).toHaveAttribute('aria-invalid', 'true')
      await expect(items).toHaveAccessibleDescription(new RegExp(t.errors.items.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      await expect(items).toBeFocused()
      const localizedItems = locale === 'ar' ? '١٠٠' : locale === 'hi' ? '१००' : '100'
      await items.fill(localizedItems)
      await target.fill('0.0000009')
      await calculate.click()
      await expect(alert).toHaveText(t.errors.target)
      await expect(target).toBeFocused()
      if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png') })

      if (width === 320) {
        await items.fill('1000000000')
        await target.fill('0.000001')
        await calculate.click()
        expect(JSON.parse(await output.inputValue())).toMatchObject({ byteCount: 4792896861, hashCount: 27 })
        const rateText = new Intl.NumberFormat(locale, { style: 'percent', maximumSignificantDigits: 6 }).format(0.00000001)
        await expect(tool.getByText(rateText, { exact: true })).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        await items.fill(localizedItems)
      }

      await target.fill(locale === 'ar' ? '٠٫١' : locale === 'de' ? '0,1' : '0.1')
      await calculate.click()
      expect(JSON.parse(await output.inputValue())).toMatchObject({ byteCount: 180, hashCount: 10 })
      const lines = await tool.locator('dl dd bdi').evaluateAll(values => values.map(value => {
        const range = document.createRange()
        range.selectNodeContents(value)
        // Bidi runs can generate several rectangles on the same line.
        return new Set(Array.from(range.getClientRects(), rect => rect.top)).size
      }))
      expect(lines).toEqual([1, 1, 1, 1])
      await openFaq(page, locale)
      expect(await page.locator('body').innerText()).not.toMatch(/(?:bloomFilter|tools\.bloom-filter-calculator)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-${colorScheme}.png`), fullPage: true })
      expect(errors).toEqual([])
    })
  }
})
