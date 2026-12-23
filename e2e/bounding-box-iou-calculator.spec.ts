import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'bounding-box-iou-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/bounding-box-iou-calculator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { tools, boundingBoxIou: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, workbench, guide: tools[id],
    a: tool.getByRole('textbox', { name: t.boxA, exact: true }),
    b: tool.getByRole('textbox', { name: t.boxB, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    output: tool.getByRole('textbox', { name: t.report, exact: true }),
    diagram: tool.getByRole('figure', { name: t.diagram }),
    score: tool.getByTestId('iou-score'),
    error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', intercepted => intercepted.abort())
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('calculates overlap by keyboard and copies and downloads an exact area report', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await expect(f.a).toBeEditable()
  const dataRequests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })
  await f.a.fill('-.5,0,.5,1')
  await f.b.fill('0 0 .75 .5')
  await f.b.press('Tab')
  await expect(f.button(f.t.calculate)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.diagram).toBeVisible()
  await expect(f.score).toHaveText('0.22222222222222')
  const report = {
    boxA: { xMin: -0.5, yMin: 0, xMax: 0.5, yMax: 1 },
    boxB: { xMin: 0, yMin: 0, xMax: 0.75, yMax: 0.5 },
    intersection: { xMin: 0, yMin: 0, xMax: 0.5, yMax: 0.5 },
    areaA: '1', areaB: '0.375', intersectionArea: '0.25', unionArea: '1.125', iou: 2 / 9,
  }
  expect(JSON.parse(await f.output.inputValue())).toEqual(report)
  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('bounding-box-iou.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(clipboard)
  expect(JSON.parse(clipboard)).toEqual(report)
  expect(dataRequests).toEqual([])
})

test('focuses the faulty box and handles touching or identical boxes after corrections', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  const calculate = f.button(f.t.calculate)
  await calculate.click()
  await expect(f.a).toBeFocused()
  await expect(f.a).toHaveAttribute('aria-invalid', 'true')
  await expect(f.a).toHaveAccessibleDescription(new RegExp(f.t.errors.format))

  await f.button(f.workbench.example).click()
  await expect(f.score).toHaveText('0.25')
  await f.b.fill('0 0 0 10')
  await expect(f.output).toHaveCount(0)
  await calculate.click()
  await expect(f.b).toBeFocused()
  await expect(f.error).toHaveText(f.t.errors.edges)
  await expect(f.button(f.workbench.download)).toHaveCount(0)

  await f.b.fill('0 0 1000000.000001 1')
  await calculate.click()
  await expect(f.error).toHaveText(f.t.errors.range)
  const overlong = '0'.repeat(121)
  await f.b.fill(overlong)
  await calculate.click()
  await expect(f.error).toHaveText(f.t.errors.length.replace('{limit}', '120'))
  await expect(f.b).toHaveValue(overlong)

  await f.b.fill('110 20 210 120')
  await calculate.click()
  await expect(f.score).toHaveText('0')
  expect(JSON.parse(await f.output.inputValue())).toMatchObject({ intersection: null, intersectionArea: '0', unionArea: '20000' })
  await f.b.fill(await f.a.inputValue())
  await calculate.click()
  await expect(f.score).toHaveText('1')
  await f.button(f.workbench.clear).press('Enter')
  await expect(f.a).toBeFocused()
  await expect(f.a).toHaveValue('')
  await expect(f.b).toHaveValue('')
  await expect(f.error).toHaveCount(0)
  await expect(f.tool.getByRole('status')).toHaveText(f.t.empty)
})

test('finds the tool in the image category, localized search and saved views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('标注框重叠')
  await expect(card.getByRole('link', { name: '边界框交并比计算器' })).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-image')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-image').click()
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('detection box overlap')
  await page.keyboard.press('ArrowDown')
  await expect(search.getByRole('link', { name: /Bounding Box IoU Calculator/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  const favorite = page.getByTestId('tool-page-favorite')
  await favorite.click()
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('localizes controls, errors, the report and FAQ in twelve languages including narrow RTL', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = form(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)

    await f.button(f.t.calculate).click()
    await expect(f.error).toHaveText(f.t.errors.format)
    await f.button(f.workbench.example).click()
    await expect(f.a).toHaveAttribute('dir', 'ltr')
    await expect(f.b).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    await expect(f.diagram).toBeVisible()
    await expect(f.score).toHaveText(new Intl.NumberFormat(locale).format(0.25))
    expect(JSON.parse(await f.output.inputValue())).toMatchObject({ iou: 0.25, intersectionArea: '4000' })
    await expect(page.getByText(f.t.unionArea, { exact: true })).toBeVisible()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[1]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    const answer = page.getByText(faq.answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport({ ratio: 1 })
    await expect(f.tool).not.toContainText(/boundingBoxIou\.|tools\.bounding-box-iou-calculator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('keeps the diagram and coordinates accessible in both themes on desktop and mobile', async ({ page }, info) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.workbench.example).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      const input = (await f.tool.locator('form').boundingBox())!
      const diagram = (await f.diagram.boundingBox())!
      if (width === 390) {
        expect(diagram.x).toBeCloseTo(input.x, 0)
        expect(diagram.y).toBeGreaterThan(input.y + input.height)
      } else {
        expect(diagram.x).toBeGreaterThan(input.x + input.width)
        expect(diagram.y).toBeLessThan(input.y + input.height)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
