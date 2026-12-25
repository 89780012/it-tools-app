import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'proportional-allocation-calculator'
const route = `/tools/${id}`
const origin = 'https://www.toolkitpub.com'
type Messages = typeof import('../src/i18n/messages/proportional-allocation-calculator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, allocation: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, guide: tools[id], workbench,
    total: tool.getByRole('textbox', { name: t.total, exact: true }),
    weights: tool.getByRole('textbox', { name: t.weights, exact: true }),
    table: tool.getByRole('table', { name: t.shares, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('allocates whole units from decimal weights and exports the full JSON by both actions', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await expect(f.button(f.workbench.download)).toHaveCount(0)
  const dataRequests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })

  await f.total.fill('11')
  await f.total.press('Tab')
  await expect(f.weights).toBeFocused()
  await f.weights.fill('North = 2.5\nSouth = 1,5\nCentral = 0.5')
  await f.weights.press('Tab')
  await expect(f.button(f.t.calculate)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.tool.getByText('Total allocated 11 · Item count 3')).toBeVisible()
  await expect(f.table.getByRole('rowheader')).toHaveText(['North', 'South', 'Central'], { useInnerText: true })
  await expect(f.table.getByRole('row').filter({ hasText: 'South' }).getByRole('cell')).toHaveText(['1.5', '4'])

  const report = {
    total: 11,
    items: [
      { name: 'North', weight: '2.5', units: 6 },
      { name: 'South', weight: '1.5', units: 4 },
      { name: 'Central', weight: '0.5', units: 1 },
    ],
  }
  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))).toEqual(report)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('proportional-allocation.json')
  expect(JSON.parse(readFileSync(await download.path(), 'utf8'))).toEqual(report)
  expect(dataRequests).toEqual([])
})

test('reports invalid totals and weights, invalidates old results and resets both fields', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.t.calculate).click()
  await expect(f.error).toHaveText(f.t.errors.total.replace('{total}', '1,000,000,000,000'))
  await expect(f.total).toBeFocused()
  await expect(f.total).toHaveAttribute('aria-invalid', 'true')

  await f.button(f.workbench.example).click()
  await expect(f.total).toBeFocused()
  await f.button(f.t.calculate).click()
  await expect(f.table.getByRole('row').nth(1).getByRole('cell')).toHaveText(['1', '34'])
  await f.weights.fill('B = 1\n\nB = 2')
  await expect(f.table).toHaveCount(0)
  await expect(f.button(f.workbench.copy)).toHaveCount(0)
  await f.button(f.t.calculate).click()
  const duplicate = f.t.errors.duplicate.replace('{line}', '3')
  await expect(f.error).toHaveText(duplicate)
  await expect(f.weights).toBeFocused()
  await expect(f.weights).toHaveAttribute('aria-invalid', 'true')
  await expect(f.weights).toHaveAccessibleDescription(`${f.t.weightsHint} A = 1.5 ${duplicate}`)
  await f.weights.fill('A=0\nB=0')
  await f.button(f.t.calculate).click()
  await expect(f.error).toHaveText(f.t.errors.zeroWeight)

  await f.button(f.workbench.clear).press('Enter')
  await expect(f.total).toBeFocused()
  await expect(f.total).toHaveValue('')
  await expect(f.weights).toHaveValue('')
  await expect(f.error).toHaveCount(0)
  await expect(f.weights).not.toHaveAttribute('aria-invalid')
  await expect(f.tool.getByRole('status')).toHaveText(f.t.empty)
})

test('is discoverable through categories, localized search, favorites and recents', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('预算分摊')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-developer').click()
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('tool-search').fill('integer split')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('largest remainder')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('localizes the tool, validation, results and FAQ in all 12 languages', async ({ page }, info) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  const html = page.locator('html')
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const number = new Intl.NumberFormat(locale)
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.weights).toHaveAttribute('dir', 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${origin}${path}`)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', `${origin}/og-image.png`)
    await f.total.fill('12')
    await f.weights.fill('\nA = 1.1234567')
    await f.button(f.t.calculate).click()
    await expect(f.error).toHaveText(f.t.errors.weight.replace('{line}', number.format(2))
      .replace('{weight}', number.format(1_000_000_000_000)))
    await f.button(f.workbench.example).click()
    await f.button(f.t.calculate).click()
    await expect(f.table.getByRole('row')).toHaveCount(4)
    await expect(f.table.getByRole('columnheader', { name: f.t.units })).toBeVisible()
    await expect(f.table.getByRole('row').nth(1).getByRole('cell').last()).toHaveText(number.format(34))
    await expect(f.button(f.workbench.download)).toBeEnabled()
    if (locale === 'ar') {
      await f.total.fill('١٠٠٠٠٠٠٠٠٠٠٠٠')
      await f.weights.fill('المخزون=٩٩٩٩٩٩٩٩٩٩٩٩٫٩٩٩٩٩٩\nالمستودع=١')
      await f.button(f.t.calculate).click()
      await expect(f.table.getByRole('row').nth(1).getByRole('cell').last()).toHaveText(number.format(999_999_999_999))
      await expect(f.table.getByRole('columnheader', { name: f.t.weight })).toHaveCount(0)
      await expect(f.table.getByRole('rowheader', { name: /المخزون/ })).toContainText('999999999999.999999')
    }

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.locator('main')).not.toContainText(/allocation\.(errors|weights)|tools\.proportional-allocation-calculator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      if (locale === 'ar') {
        const heading = await f.tool.getByText(f.workbench.result, { exact: true }).evaluate(element => {
          const range = document.createRange()
          range.selectNodeContents(element)
          return range.getBoundingClientRect().toJSON()
        })
        const cat = page.getByTestId('new-arrivals').locator('button[aria-controls="new-arrivals-board"]')
        await expect(cat).toBeVisible()
        const catBox = (await cat.boundingBox())!
        expect(heading.right <= catBox.x || heading.bottom <= catBox.y || heading.top >= catBox.y + catBox.height).toBe(true)
      }
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(pageErrors).toEqual([])
})

test('fits the allocation form and table on mobile and desktop in both themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.calculate).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.table).toBeVisible()
      await expect(f.button(f.workbench.download)).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
