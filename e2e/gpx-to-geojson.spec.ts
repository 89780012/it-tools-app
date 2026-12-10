import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'gpx-to-geojson'
const path = `/tools/${id}`
const origin = 'https://www.toolkitpub.com'
const fileXml = '<gpx><wpt lat="48.8" lon="2.3"><name>Départ</name><ele>0</ele></wpt></gpx>'
const fileFeatures = [{
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [2.3, 48.8] },
  properties: { kind: 'waypoint', name: 'Départ', elevation: 0 },
}]

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8'))
  const shared = JSON.parse(readFileSync(new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8'))
  return { labels: messages.gpxToGeoJson, content: messages.tools[id], workbench: shared.workbench }
}

async function expectNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('desktop discovery, file input, save, file errors and clear', async ({ page }, info) => {
  const { labels, workbench } = messagesFor('en')
  const apiRequests: string[] = []
  const pageErrors: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url())
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const developer = sidebar.getByTestId('sidebar-category-developer')
  await developer.press('Enter')
  const preview = developer.locator('..').locator('a[href^="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').press('Enter')
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId(/^tool-card-/)).toHaveCount(36)
  const card = page.getByTestId(`tool-card-${id}`)
  if (await card.count() === 0) {
    await page.getByRole('button', { name: 'Next', exact: true }).press('Enter')
    await expect(page).toHaveURL(/page=2/)
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Garmin')
  const match = dialog.locator(`a[href="${path}"]`)
  await expect(match).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(preview).toHaveCount(9)

  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const source = tool.getByRole('textbox', { name: labels.source })
  const output = tool.getByTestId('tool-output')
  await button(labels.convert).press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.required)
  await expect(source).toBeFocused()

  const chooser = page.waitForEvent('filechooser')
  await button(labels.openFile).press('Enter')
  await (await chooser).setFiles({ name: 'trail.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('\uFEFF' + fileXml) })
  await expect(source).toHaveValue(fileXml)
  await expect(tool.getByText('trail.gpx', { exact: true })).toBeVisible()
  await button(labels.convert).press('Enter')
  await expect(output).toBeVisible()
  const value = await output.inputValue()
  expect(JSON.parse(value)).toEqual({ type: 'FeatureCollection', features: fileFeatures })
  await button(workbench.copy).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
  const pending = page.waitForEvent('download')
  await button(workbench.download).press('Enter')
  const download = await pending
  expect(download.suggestedFilename()).toBe('converted.geojson')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(value)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await expectNoOverflow(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  const file = tool.locator('input[type="file"]')
  await file.setInputFiles({ name: 'invalid.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from([0xff]) })
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.fileEncoding)
  await expect(button(labels.openFile)).toBeFocused()
  await expect(output).toHaveCount(0)
  await file.setInputFiles({ name: 'large.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.alloc(1024 * 1024 + 1) })
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.fileLimit)
  await source.fill(fileXml)
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await button(labels.convert).press('Enter')
  await expect(output).toBeVisible()
  await button(workbench.clear).press('Enter')
  await expect(source).toBeFocused()
  await expect(source).toHaveValue('')
  await expect(output).toHaveCount(0)

  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await page.reload()
    await expect(page.getByTestId(`view-${view}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  expect(apiRequests).toEqual([])
  expect(pageErrors).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile search, conversion, input error and FAQ`, async ({ page }, info) => {
    const { labels, content, workbench } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: rtl ? 'dark' : 'light' })
    await page.goto(prefix || '/')
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(content.name)
    const link = page.getByTestId(`tool-card-${id}`).getByRole('link')
    await expect(link).toHaveAttribute('href', prefix + path)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + path)
    await expect(page.locator('main h1')).toHaveText(content.name)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + prefix + path)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', origin + '/og-image.png')
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', origin + '/og-image.png')

    const tool = page.locator(`[data-tool="${id}"]`)
    const input = tool.getByRole('textbox', { name: labels.source })
    const output = tool.getByRole('textbox', { name: labels.output })
    await expect(input).toHaveAttribute('dir', 'ltr')
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(input).toHaveValue(/<gpx/)
    const convert = tool.getByRole('button', { name: labels.convert, exact: true })
    await convert.click()
    await expect(output).toHaveAttribute('dir', 'ltr')
    const geojson = JSON.parse(await output.inputValue())
    expect(geojson.type).toBe('FeatureCollection')
    expect(geojson.features.map((feature: { geometry: { type: string } }) => feature.geometry.type)).toEqual(['Point', 'LineString', 'LineString', 'Point'])
    expect(geojson.features[2].properties).toMatchObject({ track: 1, segment: 1, elevations: [1035, null], times: ['2026-06-15T08:00:00Z', null] })
    expect(geojson.features[3].properties).toMatchObject({ track: 1, segment: 2 })
    await expectNoOverflow(page)
    if (rtl || locale === 'zh' || locale === 'hi') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }

    await input.fill('<gpx><wpt lat="91" lon="0"/></gpx>')
    await expect(output).toHaveCount(0)
    await convert.click()
    const index = await page.evaluate(lng => new Intl.NumberFormat(lng).format(1), locale)
    const error = labels.errors.coordinates.replace('{index}', index)
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAccessibleDescription(`${labels.hint} ${error}`)
    const faq = content.faq[0]
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await page.getByRole('button', { name: faq.question, exact: true }).press('Enter')
    await expect(answer).toBeVisible()
    expect(await page.getByRole('main').innerText()).not.toMatch(/gpxToGeoJson\.|tools\.gpx-to-geojson\.|workbench\.|seo\./)
    await expectNoOverflow(page)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }
  })
}
