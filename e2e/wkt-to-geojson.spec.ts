import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'wkt-to-geojson'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/wkt-to-geojson-additions/en.json')
type SharedMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, wktToGeoJson: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as SharedMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    tool, t, guide: tools[id], workbench, button,
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    output: tool.getByRole('textbox', { name: t.output, exact: true }),
    alert: tool.getByRole('alert'),
  }
}

test('converts pasted EWKT, copies and downloads the same geometry, and clears', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await expect(f.tool.getByText(f.t.empty)).toBeVisible()
  await expect(f.output).toHaveCount(0)
  await f.source.fill('SRID=4326;MULTIPOINT ((-73.98 40.75), (2.35 48.85))')
  await f.source.press('Tab')
  await expect(f.button(f.t.convert)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.output).toBeVisible()
  const value = await f.output.inputValue()
  expect(JSON.parse(value)).toEqual({ type: 'MultiPoint', coordinates: [[-73.98, 40.75], [2.35, 48.85]] })
  await expect(f.tool.getByText('Coordinate pairs: 2 · MultiPoint')).toBeVisible()

  await f.button(f.workbench.copy).click()
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
  const [download] = await Promise.all([
    page.waitForEvent('download'), f.button(f.workbench.download).click(),
  ])
  expect(download.suggestedFilename()).toBe('geometry.geojson')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(value)

  await f.button(f.workbench.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.output).toHaveCount(0)
  await expect(f.tool.getByText(f.t.empty)).toBeVisible()
})

test('reports actionable errors and removes stale export when the source changes', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(route)
  const f = controls(page)
  await f.button(f.t.convert).click()
  await expect(f.alert).toHaveText(f.t.errors.required)
  await expect(f.source).toBeFocused()
  await f.button(f.workbench.example).click()
  await expect(f.source).toHaveValue(/GEOMETRYCOLLECTION/)
  await f.source.press('Tab')
  await page.keyboard.press('Enter')
  await expect(f.output).toHaveValue(/"type": "GeometryCollection"/)
  await f.source.fill('LINESTRING (0 0,\n  1 91)')
  await expect(f.button(f.workbench.copy)).toHaveCount(0)
  await f.button(f.t.convert).click()
  const message = `${f.t.errors.coordinates} Line 2, column 5.`
  await expect(f.alert).toHaveText(message)
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAccessibleDescription(`${f.t.hint} ${message}`)
  await expect(f.source).toBeFocused()

  await f.source.fill('SRID=3857;POINT(1 2)')
  await expect(f.alert).toHaveCount(0)
  await f.button(f.t.convert).click()
  await expect(f.alert).toHaveText(`${f.t.errors.srid} Line 1, column 6.`)
  await f.source.fill('SRID=4326;POINT(1 2)')
  await f.button(f.t.convert).click()
  await expect(f.alert).toHaveCount(0)
  await expect(f.output).toHaveValue(/"type": "Point"/)
  expect(errors).toEqual([])
})

test('finds the converter in localized catalog search, global search, category, favorites and recents', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  const search = page.getByTestId('tool-search')
  await page.goto('/zh')
  await search.fill('WKT 转 GeoJSON')
  await expect(card.getByRole('link', { name: 'WKT 转 GeoJSON' })).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  await search.fill('ST_AsEWKT')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  await search.fill('')
  await page.getByTestId('category-developer').click()
  const category = visibleToolsConfig.find(group => group.id === 'developer')!
  const categoryPage = Math.floor(category.tools.findIndex(tool => tool.id === id) / 36) + 1
  for (let current = 1; current < categoryPage; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card).toBeVisible()

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('ST_AsEWKT')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', route)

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

test('localizes the workbench, diagnostics and expandable FAQ in all 12 languages', async ({ page }, info) => {
  for (const locale of locales) {
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${prefix}${route}`)
    const f = controls(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await f.source.fill('POINT Z (1 2 3)')
    await f.button(f.t.convert).click()
    await expect(f.alert).toContainText(f.t.errors.dimensions)
    const location = f.t.location.replace('{line}', new Intl.NumberFormat(locale).format(1))
      .replace('{column}', new Intl.NumberFormat(locale).format(7))
    await expect(f.alert).toContainText(location)
    await f.button(f.workbench.example).click()
    await f.button(f.t.convert).click()
    await expect(f.output).toHaveValue(/"type": "GeometryCollection"/)
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    await expect(f.button(f.workbench.copy)).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    const answer = page.getByText(faq.answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport()
    await expect(f.tool).not.toContainText(/wktToGeoJson\.|tools\.wkt-to-geojson\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
})

test('keeps the input and result usable on mobile and desktop in both themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.convert).click()
  await expect(f.output).toBeVisible()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      const source = (await f.source.boundingBox())!
      const output = (await f.output.boundingBox())!
      if (width === 390) {
        expect(output.x).toBeCloseTo(source.x, 0)
        expect(output.y).toBeGreaterThan(source.y + source.height)
      } else {
        expect(output.x).toBeGreaterThan(source.x + source.width)
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
