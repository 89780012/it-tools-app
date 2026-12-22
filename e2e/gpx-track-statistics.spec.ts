import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { gpxStatisticsExample } from '../src/lib/gpx-track-statistics'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'gpx-track-statistics'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/gpx-track-statistics-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { tools, gpxTrackStatistics: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, workbench, guide: tools[id],
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    table: tool.getByRole('table', { name: t.segments, exact: true }),
    counts: tool.getByTestId('gpx-counts'),
    summary: tool.getByTestId('gpx-summary'),
    coverage: tool.getByTestId('gpx-elevation-coverage'),
    error: tool.getByRole('alert'),
  }
}

test('reads a GPX file, analyzes it by keyboard and exports identical JSON by both actions', async ({ page }) => {
  await page.route('https://www.googletagmanager.com/gtag/js?*', route => route.abort())
  await page.goto(route)
  const f = form(page)
  const requests: string[] = []
  await expect(f.source).toBeEditable()
  page.on('request', request => requests.push(request.url()))
  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    f.button(f.t.openFile).click(),
  ])
  await fileChooser.setFiles({ name: 'morning.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpxStatisticsExample) })
  await expect(f.source).toHaveValue(gpxStatisticsExample)
  await expect(f.tool.getByText('morning.gpx', { exact: true })).toBeVisible()
  await f.source.press('Tab')
  await expect(f.button(f.t.analyze)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.counts).toHaveText('Tracks: 1 · Segments: 2 · Points: 5')
  await expect(f.summary.getByText('0.972 km', { exact: true })).toBeVisible()
  await expect(f.summary.getByText('45 m', { exact: true })).toBeVisible()
  await expect(f.coverage).toHaveText('Elevation available for 3 of 3 adjacent point pairs.')
  await expect(f.table.getByRole('rowheader', { name: 'Track 1, segment 2' })).toBeVisible()
  expect(requests).toEqual([])

  await f.button(f.workbench.copy).click()
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  const report = JSON.parse(clipboard)
  expect(report.summary).toMatchObject({ tracks: 1, segments: 2, points: 5, ascentMeters: 45, descentMeters: 5 })
  expect(report.summary.distanceMeters).toBeCloseTo(972.2503, 3)
  expect(report.segments).toMatchObject([{ segment: 1, ascentMeters: 25 }, { segment: 2, ascentMeters: 20 }])
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('gpx-track-statistics.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(clipboard)
})

test('reports an empty field, malformed XML, route-only data and bad UTF-8, then clears recoverably', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  const analyze = f.button(f.t.analyze)
  await analyze.click()
  await expect(f.error).toHaveText(f.t.errors.required)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAccessibleDescription(`${f.t.hint} ${f.t.errors.required}`)
  await f.source.fill('<gpx><trk></gpx>')
  await analyze.click()
  await expect(f.error).toHaveText(f.t.errors.xml)
  await f.source.fill('<gpx><rte><rtept lat="0" lon="0"/></rte></gpx>')
  await analyze.click()
  await expect(f.error).toHaveText(f.t.errors.noTrack)

  const file = f.tool.locator('input[type=file]')
  await file.setInputFiles({ name: 'bad.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from([0xff]) })
  await expect(f.error).toHaveText(f.t.errors.fileEncoding)
  await expect(f.button(f.t.openFile)).toHaveAccessibleDescription(f.t.errors.fileEncoding)
  await expect(analyze).toBeDisabled()
  await f.button(f.workbench.example).click()
  await expect(f.source).toBeFocused()
  await analyze.click()
  await expect(f.summary).toBeVisible()
  await f.button(f.workbench.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.counts).toHaveText(f.t.empty)
  await expect(f.summary).toHaveCount(0)
  await expect(f.button(f.workbench.download)).toHaveCount(0)
})

test('limits the segment table to ten rows per page and exports every row', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  const segment = '<trkseg><trkpt lat="0" lon="0"/></trkseg>'
  await f.source.fill(`<gpx><trk>${segment.repeat(11)}</trk></gpx>`)
  await f.button(f.t.analyze).click()
  await expect(f.summary.getByText('0 km', { exact: true })).toBeVisible()
  await expect(f.summary.getByText(f.t.unavailable, { exact: true })).toHaveCount(4)
  await expect(f.table.getByRole('rowheader')).toHaveCount(10)
  await f.button('Next').press('Enter')
  await expect(f.table.getByRole('rowheader')).toHaveText('Track 1, segment 11')
  await expect(f.button('Next')).toBeDisabled()
  await expect(f.tool.getByText('Page 2 of 2', { exact: true })).toBeVisible()
  await f.button(f.workbench.copy).click()
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(clipboard).segments).toHaveLength(11)
})

test('finds the tool in localized and keyboard search, in the full category and in saved views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('累计爬升')
  await expect(card.getByRole('link', { name: 'GPX 轨迹统计' })).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const developer = sidebar.getByTestId('sidebar-category-developer')
  await developer.click()
  await expect(developer.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const index = visibleToolsConfig.find(group => group.id === 'developer')!.tools.findIndex(tool => tool.id === id)
  for (let skipped = 0; skipped < Math.floor(index / 36); skipped++) {
    await page.getByRole('navigation', { name: 'Tool pages' }).getByRole('button', { name: 'Next' }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('cumulative ascent')
  await page.keyboard.press('ArrowDown')
  await expect(search.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await page.getByTestId('tool-page-favorite').click()
  await expect(page.getByTestId('tool-page-favorite')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('localizes the result, input errors and help in twelve languages, including narrow Arabic RTL', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = form(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)
    await f.button(f.t.analyze).click()
    await expect(f.error).toHaveText(f.t.errors.required)
    await f.button(f.workbench.example).click()
    await expect(f.source).toHaveValue(gpxStatisticsExample)
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await f.button(f.t.analyze).click()
    await expect(f.table).toBeVisible()
    await expect(f.summary.getByText(f.t.ascent, { exact: true })).toBeVisible()
    const numbers = new Intl.NumberFormat(locale)
    await expect(f.coverage).toHaveText(f.t.coverage.replace('{covered}', numbers.format(3)).replace('{total}', numbers.format(3)))
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[1]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    const answer = page.getByText(faq.answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport()
    await expect(f.tool).not.toContainText(/gpxTrackStatistics\.|tools\.gpx-track-statistics\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true })
    }
  }
  expect(errors).toEqual([])
})

test('keeps result panels and a keyboard-scrollable table in both themes on desktop and mobile', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(route)
  const f = form(page)
  await f.button(f.workbench.example).click()
  await f.button(f.t.analyze).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      const input = (await f.source.boundingBox())!
      const result = (await f.summary.boundingBox())!
      if (width === 390) {
        expect(input.x).toBeCloseTo(result.x, 0)
        expect(result.y).toBeGreaterThan(input.y + input.height)
      } else {
        expect(result.x).toBeGreaterThan(input.x + input.width)
      }
      const tableRegion = f.tool.getByRole('region', { name: f.t.segments })
      await tableRegion.focus()
      await expect(tableRegion).toBeFocused()
      if (await tableRegion.evaluate(element => element.scrollWidth > element.clientWidth)) {
        await tableRegion.press('ArrowRight')
        await expect.poll(() => tableRegion.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
        await tableRegion.evaluate(element => element.scrollTo({ left: 0, behavior: 'instant' }))
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => {
        (document.activeElement as HTMLElement | null)?.blur()
        window.scrollTo({ top: 0, behavior: 'instant' })
      })
      await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true })
    }
  }
})
