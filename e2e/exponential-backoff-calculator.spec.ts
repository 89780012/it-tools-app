import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'exponential-backoff-calculator'
const route = `/tools/${id}`
const selector = `[data-tool="${id}"]`
type Messages = typeof import('../src/i18n/messages/exponential-backoff-calculator-additions/en.json')
type CoreMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function labels(locale: Locale) {
  const { tools, backoffCalculator } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Messages
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as CoreMessages
  return { guide: tools[id], t: backoffCalculator, workbench }
}

async function openFaq(page: Page, item: Messages['tools'][typeof id]['faq'][number]) {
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

test('desktop category, keyboard search, repeat schedules, exports and saved views', async ({ page }, info) => {
  const { guide, t, workbench } = labels('en')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')

  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-api')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/curl-converter')
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page.getByTestId('category-api')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link', { name: guide.name, exact: true })).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${route}"]`)
  await search.fill('capped backoff')
  await expect(match).toBeVisible()
  await search.fill('指数退避')
  await search.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/retry-after-calculator"]')).toBeVisible()

  const tool = page.locator(selector)
  const initial = tool.getByRole('textbox', { name: t.initialDelay, exact: true })
  const multiplier = tool.getByRole('textbox', { name: t.multiplier, exact: true })
  const cap = tool.getByRole('textbox', { name: t.maxDelay, exact: true })
  const retries = tool.getByRole('textbox', { name: t.retryCount, exact: true })
  const jitter = tool.getByRole('combobox', { name: t.jitter, exact: true })
  const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
  const json = tool.getByRole('textbox', { name: t.report, exact: true })
  const schedule = tool.getByRole('region', { name: t.schedule, exact: true })

  await calculate.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.initialDelay)
  await expect(initial).toBeFocused()
  await expect(initial).toHaveAccessibleDescription(t.errors.initialDelay)
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(initial).toBeFocused()
  await expect(jitter).toHaveValue('full')
  await initial.press('Enter')
  await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
  await expect(schedule.getByRole('row')).toHaveCount(6)
  await expect(schedule.getByRole('row').last().getByRole('cell')).toHaveText(['5,000', '0–5,000', '12,500'])
  await expect(tool.locator('dd')).toHaveText(['0', '6,250', '12,500'])
  const exported = await json.inputValue()
  expect(JSON.parse(exported)).toMatchObject({
    initialDelayMs: 500, multiplier: 2, maxDelayMs: 5000, retryCount: 5, jitter: 'full',
    minimumWaitMs: 0, expectedWaitMs: 6250, maximumWaitMs: 12500,
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exported)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('exponential-backoff.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(exported)

  await jitter.selectOption('equal')
  await expect(json).toHaveCount(0)
  await cap.fill('5')
  await retries.fill('1')
  await calculate.click()
  await expect(schedule.getByRole('row').last().getByRole('cell')).toHaveText(['5', '3–5', '5'])
  await expect(tool.locator('dd')).toHaveText(['3', '4', '5'])
  await multiplier.fill('1.125')
  await calculate.click()
  await expect(json).toHaveCount(0)
  await expect(tool.getByRole('alert')).toHaveText(t.errors.multiplier)
  await expect(multiplier).toBeFocused()
  await expect(multiplier).toHaveAttribute('aria-invalid', 'true')

  await initial.fill('86400000')
  await cap.fill('86400000')
  await multiplier.fill('10')
  await retries.fill('100')
  await jitter.selectOption('none')
  await calculate.click()
  await expect(schedule.getByRole('row')).toHaveCount(101)
  await schedule.press('PageDown')
  await expect(schedule).toBeFocused()
  await expect.poll(() => schedule.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  await expect(tool.locator('dd')).toHaveText(['8,640,000,000', '8,640,000,000', '8,640,000,000'])

  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await calculate.click()
  await openFaq(page, guide.faq[1])
  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(json).toHaveValue(exported)
  await page.screenshot({ path: info.outputPath('desktop-dark.png') })

  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(initial).toBeFocused()
  for (const field of [initial, multiplier, cap, retries]) await expect(field).toHaveValue('')
  await expect(jitter).toHaveValue('none')
  await expect(json).toHaveCount(0)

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
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  expect(errors).toEqual([])
})

test.describe('mobile localization and help', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} discovery, scheduling, invalid input and FAQ`, async ({ page }, info) => {
      const { guide, t, workbench } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const width = ['ar', 'de', 'hi'].includes(locale) ? 320 : 390
      const colorScheme = locale === 'ar' ? 'dark' : 'light'
      const scriptRequests: string[] = []
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const asset = new URL(request.url()).pathname
        if (/^\/assets\/.*\.js$/.test(asset)) scriptRequests.push(asset)
      })
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme })
      await page.goto(prefix || '/')
      const search = page.getByTestId('tool-search')
      await expect(search).toBeInViewport()
      await search.fill(guide.name)
      const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name, exact: true })
      await expect(link).toHaveAttribute('href', `${prefix}${route}`)
      expect(scriptRequests.filter(asset => asset.startsWith('/assets/messages-'))).toEqual([
        expect.stringMatching(`/messages-${locale}-`),
      ])
      expect(scriptRequests.filter(asset => asset.startsWith('/assets/page-'))).toEqual([])
      await link.click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `https://www.toolkitpub.com${prefix}${route}`)
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', 'https://www.toolkitpub.com/og-image.png')

      const tool = page.locator(selector)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      expect(scriptRequests.some(asset => asset.startsWith('/assets/page-'))).toBe(true)
      const initial = tool.getByRole('textbox', { name: t.initialDelay, exact: true })
      const multiplier = tool.getByRole('textbox', { name: t.multiplier, exact: true })
      const retries = tool.getByRole('textbox', { name: t.retryCount, exact: true })
      const jitter = tool.getByRole('combobox', { name: t.jitter, exact: true })
      const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
      const json = tool.getByRole('textbox', { name: t.report, exact: true })
      const schedule = tool.getByRole('region', { name: t.schedule, exact: true })
      await tool.getByRole('button', { name: workbench.example, exact: true }).click()
      if (locale === 'ar') {
        await initial.fill('٥٠٠')
        await multiplier.fill('٢٫٠')
      }
      if (locale === 'hi') await initial.fill('५००')
      if (['de', 'fr'].includes(locale)) await multiplier.fill('2,00')
      await calculate.click()
      await expect(tool.getByText(t.ready, { exact: true })).toBeVisible()
      await expect(json).toHaveValue(/"expectedWaitMs": 6250/)
      await expect(schedule.getByRole('row')).toHaveCount(6)
      await expect(initial).toHaveAttribute('dir', 'ltr')
      await expect(json).toHaveAttribute('dir', 'ltr')

      await retries.fill('101')
      await expect(json).toHaveCount(0)
      await calculate.click()
      const alert = tool.getByRole('alert')
      await expect(alert).toHaveText(t.errors.retryCount)
      await expect(retries).toBeFocused()
      await expect(retries).toHaveAttribute('aria-invalid', 'true')
      await expect(retries).toHaveAccessibleDescription(t.errors.retryCount)
      if (locale === 'de') {
        await alert.scrollIntoViewIfNeeded()
        await page.screenshot({ path: info.outputPath('de-mobile-error.png') })
      }
      await retries.fill('5')
      await jitter.selectOption('equal')
      await calculate.click()
      await expect(json).toHaveValue(/"expectedWaitMs": 9375/)
      await expect(schedule.getByRole('columnheader').last()).toHaveText(t.cumulative)
      if (width === 320) {
        const offset = await schedule.evaluate(element => {
          element.scrollLeft = getComputedStyle(element).direction === 'rtl' ? -9999 : 9999
          return Math.abs(element.scrollLeft)
        })
        expect(offset).toBeGreaterThan(0)
        await schedule.evaluate(element => { element.scrollLeft = 0 })
      } else {
        expect(await schedule.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      }

      await openFaq(page, guide.faq[1])
      expect(await page.locator('body').innerText()).not.toMatch(/(?:backoffCalculator|tools\.exponential-backoff-calculator)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-${colorScheme}.png`), fullPage: true })
      expect(errors).toEqual([])
    })
  }
})
