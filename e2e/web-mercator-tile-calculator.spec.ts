import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { tileLatitudeLimit } from '../src/lib/web-mercator-tile'

const id = 'web-mercator-tile-calculator'
const path = '/tools/' + id
const origin = 'https://www.toolkitpub.com'
const tokyo = { zoom: 5, x: 28, xyzY: 12, tmsY: 19 }

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8'))
  const { workbench } = JSON.parse(readFileSync(new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8'))
  return { labels: messages.mercatorTile, content: messages.tools[id], workbench }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('desktop keyboard discovery, both tile schemes, download, clipboard and saved views', async ({ page }, info) => {
  const { labels, content, workbench } = messagesFor('en')
  const errors: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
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
  const preview = developer.locator('..').locator('a[href^="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').press('Enter')
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId(/^tool-card-/)).toHaveCount(36)
  const card = page.getByTestId(`tool-card-${id}`)
  if (await card.count() === 0) await page.getByRole('button', { name: 'Next', exact: true }).press('Enter')
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  const favorite = card.getByRole('button')
  await favorite.press('Enter')
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('slippy map')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.getByRole('link', { name: new RegExp(content.name) })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(preview).toHaveCount(9)

  const tool = page.locator(`[data-tool="${id}"]`)
  const field = (name: string) => tool.getByRole('textbox', { name, exact: true })
  const calculate = tool.getByRole('button', { name: labels.calculate, exact: true })
  const output = field(labels.output)
  const readResult = async () => JSON.parse(await output.inputValue())
  await calculate.press('Enter')
  await expect(field(labels.zoom)).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.required)

  await field(labels.zoom).fill('5')
  await field(labels.longitude).fill('139.6917')
  await field(labels.latitude).fill('35.6895')
  await field(labels.latitude).press('Enter')
  await expect(output).toBeVisible()
  const coordinateResult = await readResult()
  expect(coordinateResult).toMatchObject({ ...tokyo, bounds: { west: 135, east: 146.25 } })
  expect(coordinateResult.bounds.north).toBeCloseTo(40.9798980696, 10)
  expect(coordinateResult.bounds.south).toBeCloseTo(31.9521622380, 10)

  await tool.getByRole('combobox', { name: labels.mode }).selectOption('tile')
  const scheme = tool.getByRole('combobox', { name: labels.scheme })
  await expect(output).toHaveCount(0)
  expect(await scheme.inputValue()).toBe('xyz')
  await field(labels.x).fill('28')
  await field(labels.y).fill('12')
  await calculate.press('Enter')
  expect(await readResult()).toEqual(coordinateResult)
  await scheme.selectOption('tms')
  await field(labels.y).fill('32')
  await calculate.press('Enter')
  await expect(output).toHaveCount(0)
  await expect(field(labels.y)).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.indexRange.replace('{max}', '31'))
  await tool.getByRole('button', { name: workbench.example, exact: true }).press('Enter')
  await expect(field(labels.y)).toHaveValue('19')
  expect(await readResult()).toEqual(coordinateResult)

  const json = await output.inputValue()
  await tool.getByRole('button', { name: workbench.copy, exact: true }).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json)
  const downloadPromise = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).press('Enter')
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('map-tile.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(json)
  expect(await page.locator('main a[href^="/tools/"]').evaluateAll(links =>
    links.slice(0, 3).map(link => link.getAttribute('href')),
  )).toEqual(['/tools/geojson-bbox-calculator', '/tools/coordinate-format-converter', '/tools/geohash-converter'])

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  await tool.getByRole('button', { name: workbench.clear, exact: true }).press('Enter')
  await expect(field(labels.zoom)).toBeFocused()
  await expect(field(labels.zoom)).toHaveValue('')
  await expect(field(labels.x)).toHaveValue('')
  await expect(field(labels.y)).toHaveValue('')
  await expect(output).toHaveCount(0)
  await page.getByTestId('header-catalog').click()
  for (const savedView of ['favorites', 'recent']) {
    await page.getByTestId(`view-${savedView}`).click()
    await expect(card).toBeVisible()
    await page.reload()
    await expect(page.getByTestId(`view-${savedView}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(card.getByRole('link')).toHaveAttribute('href', '/zh' + path)
  expect(apiRequests).toEqual([])
  expect(errors).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, localized validation and FAQ`, async ({ page }, info) => {
    const { labels, content, workbench } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: rtl ? 'dark' : 'light' })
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
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', origin + '/og-image.png')
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', origin + '/og-image.png')

    const tool = page.locator(`[data-tool="${id}"]`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    const latitude = tool.getByRole('textbox', { name: labels.latitude, exact: true })
    const output = tool.getByRole('textbox', { name: labels.output, exact: true })
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(tool.getByText(labels.ready, { exact: true })).toBeVisible()
    await expect(latitude).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(tool.locator('dd bdi').first()).toHaveText('5/28/12')
    expect(JSON.parse(await output.inputValue())).toMatchObject(tokyo)
    if (rtl) {
      // RTL isolation can split even a single line into multiple rectangles.
      const lineCounts = await tool.locator('dd bdi').evaluateAll(values => values.map(value =>
        new Set(Array.from(value.getClientRects(), rect => rect.y)).size,
      ))
      expect(lineCounts).toEqual([1, 1, 1, 1, 1, 1])
    }
    await checkWidth(page)
    if (locale === 'zh' || rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-success.png`), fullPage: true, animations: 'disabled' })
    }

    await latitude.fill('90')
    await expect(output).toHaveCount(0)
    await tool.getByRole('button', { name: labels.calculate, exact: true }).click()
    await expect(latitude).toBeFocused()
    await expect(latitude).toHaveAttribute('aria-invalid', 'true')
    const latitudeError = labels.errors.latitudeRange.replaceAll('{limit}', String(tileLatitudeLimit))
    await expect(tool.getByRole('alert')).toHaveText(latitudeError)
    await expect(latitude).toHaveAccessibleDescription(`${labels.coordinateHint} ${latitudeError}`)
    if (rtl) {
      const alertBounds = await tool.getByRole('alert').boundingBox()
      const latitudeBounds = await latitude.boundingBox()
      expect(alertBounds!.width).toBeGreaterThan(latitudeBounds!.width * 2)
    }
    const faq = content.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    expect(await page.getByRole('main').innerText()).not.toMatch(/mercatorTile\.|tools\.web-mercator-tile-calculator\.|workbench\.|seo\./)
    await checkWidth(page)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }
  })
}
