import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { geoJSONInputLimit } from '../src/lib/geojson-bbox'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'geojson-bbox-calculator'
const path = '/tools/' + id
const origin = 'https://www.toolkitpub.com'
const ordinary = '[-179.4, -18.1, 179.8, -16.3]'
const crossing = '[177.5, -18.1, -179.4, -16.3]'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8'))
  const { workbench } = JSON.parse(readFileSync(new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8'))
  return { labels: messages.geojsonBBox, content: messages.tools[id], workbench }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('desktop category, keyboard search, nested coordinates, export and saved views', async ({ page }, info) => {
  const { labels, content, workbench } = messagesFor('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const developer = sidebar.getByTestId('sidebar-category-developer')
  await developer.press('Enter')
  const sidebarTools = developer.locator('..').locator('a[href^="/tools/"]')
  await expect(sidebarTools).toHaveCount(8)
  await expect(sidebarTools.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').press('Enter')
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developerCount = visibleToolsConfig.find(category => category.id === 'developer')!.tools.length
  const cards = page.getByTestId(/^tool-card-/)
  await expect(cards).toHaveCount(36)
  const card = page.getByTestId(`tool-card-${id}`)
  if (await card.count() === 0) {
    await page.getByRole('button', { name: 'Next', exact: true }).press('Enter')
    await expect(cards).toHaveCount(developerCount - 36)
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  const favorite = card.getByRole('button')
  await favorite.press('Enter')
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('map extent')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.getByRole('link', { name: new RegExp(content.name) })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(sidebarTools).toHaveCount(9)
  const tool = page.locator(`[data-tool="${id}"]`)
  const source = tool.getByRole('textbox', { name: labels.source, exact: true })
  const calculate = tool.getByRole('button', { name: labels.calculate, exact: true })
  const output = tool.getByRole('textbox', { name: labels.output, exact: true })
  const shortest = tool.getByRole('checkbox', { name: labels.shortest, exact: true })
  await calculate.press('Enter')
  await expect(source).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.empty)
  await source.fill('{')
  await calculate.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.json)
  await expect(output).toHaveCount(0)

  const input = {
    type: 'FeatureCollection',
    bbox: [-180, -90, 180, 90],
    features: [
      { type: 'Feature', geometry: null, properties: null },
      {
        type: 'Feature', properties: null,
        geometry: {
          type: 'GeometryCollection',
          geometries: [
            { type: 'Point', coordinates: [177.5, -18.1, 90] },
            { type: 'MultiPoint', coordinates: [[-179.4, -16.3], [179.8, -17.2]] },
          ],
        },
      },
    ],
  }
  await source.fill(JSON.stringify(input, null, 2))
  await calculate.press('Enter')
  await expect(output).toHaveValue(ordinary)
  await expect(tool.getByText('Positions read: 3', { exact: true })).toBeVisible()
  await shortest.press('Space')
  await expect(output).toHaveValue(crossing)
  await expect(tool.getByText(labels.crosses, { exact: true })).toBeVisible()
  await tool.getByRole('button', { name: workbench.copy, exact: true }).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(crossing)
  const downloading = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).press('Enter')
  const download = await downloading
  expect(download.suggestedFilename()).toBe('bbox.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(crossing)
  expect(await page.locator('main a[href^="/tools/"]').evaluateAll(links =>
    links.slice(0, 3).map(link => link.getAttribute('href')),
  )).toEqual(['/tools/coordinate-format-converter', '/tools/coordinate-distance-calculator', '/tools/geohash-converter'])

  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(output).toHaveValue(crossing)
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp('\\b' + theme.toLowerCase() + '\\b'))
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  await tool.getByRole('button', { name: workbench.clear, exact: true }).press('Enter')
  await expect(source).toBeFocused()
  await expect(source).toHaveValue('')
  await expect(shortest).not.toBeChecked()
  await expect(output).toHaveCount(0)
  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await expect(card).toBeVisible()
    await page.reload()
    await expect(page.getByTestId(`view-${view}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(card.getByRole('link')).toHaveAttribute('href', '/zh' + path)
  expect(apiRequests).toEqual([])
  expect(pageErrors).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, bounds, coordinate error and FAQ`, async ({ page }, info) => {
    const { labels, content, workbench } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(content.name)
    const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: content.name, exact: true })
    await expect(link).toHaveAttribute('href', prefix + path)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + path)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + prefix + path)
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(locales.length)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', origin + '/og-image.png')

    const tool = page.locator(`[data-tool="${id}"]`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    const source = tool.getByRole('textbox', { name: labels.source, exact: true })
    const output = tool.getByRole('textbox', { name: labels.output, exact: true })
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(source).toBeFocused()
    await expect(source).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveValue(ordinary)
    await tool.getByRole('checkbox', { name: labels.shortest, exact: true }).check()
    await expect(output).toHaveValue(crossing)
    await expect(tool.getByText(labels.crosses, { exact: true })).toBeVisible()
    await expect(tool.locator('bdi[dir="ltr"]')).toHaveText(['177.5°', '-18.1°', '-179.4°', '-16.3°'])
    await checkWidth(page)
    if (locale === 'zh' || rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-success.png`), fullPage: true, animations: 'disabled' })
    }

    await source.fill('{"type":"Point","coordinates":[15,91]}')
    await expect(output).toHaveCount(0)
    await tool.getByRole('button', { name: labels.calculate, exact: true }).click()
    await expect(source).toBeFocused()
    await expect(source).toHaveAttribute('aria-invalid', 'true')
    const alert = tool.getByRole('alert')
    await expect(alert).toContainText(labels.errors.latitude)
    await expect(alert.locator('code')).toHaveText('$.coordinates[1]')
    await expect(alert.locator('code')).toHaveAttribute('dir', 'ltr')
    const hint = labels.hint.replace('{limit}', new Intl.NumberFormat(locale).format(geoJSONInputLimit))
    await expect(source).toHaveAccessibleDescription(`${hint} ${labels.errors.latitude} $.coordinates[1]`)
    const faq = content.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    expect(await page.getByRole('main').innerText()).not.toMatch(/geojsonBBox\.|tools\.geojson-bbox-calculator\.|workbench\.|seo\./)
    await checkWidth(page)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }
  })
}
