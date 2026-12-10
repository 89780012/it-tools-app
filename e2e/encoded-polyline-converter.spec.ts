import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'encoded-polyline-converter'
const toolPath = `/tools/${id}`
const polyline5 = '_p~iF~ps|U_ulLnnqC_mqNvxq`@'
const polyline6 = '_izlhA~rlgdF_{geC~ywl@_kwzCn`{nI'
const geometry = { type: 'LineString', coordinates: [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]] }
const origin = 'https://www.toolkitpub.com'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8'))
  const shared = JSON.parse(readFileSync(new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8'))
  return { labels: messages.encodedPolyline, content: messages.tools[id], workbench: shared.workbench }
}

async function expectNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('desktop category and keyboard search, both directions, save and clear', async ({ page }, info) => {
  const { labels, content, workbench } = messagesFor('en')
  const apiRequests: string[] = []
  const errors: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url())
  })
  page.on('pageerror', error => errors.push(error.message))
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
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(page.getByTestId(/^tool-card-/)).toHaveCount(36)
  if (await card.count() === 0) {
    await page.getByRole('button', { name: 'Next', exact: true }).press('Enter')
    await expect(page).toHaveURL(/page=2/)
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', toolPath)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('OSRM')
  const match = dialog.getByRole('link', { name: new RegExp(content.name) })
  await expect(match).toHaveAttribute('href', toolPath)
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === toolPath)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', toolPath)
  await expect(preview).toHaveCount(9)

  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const source = (name: string) => tool.getByRole('textbox', { name, exact: true })
  const output = tool.getByTestId('tool-output')
  const mode = tool.getByRole('combobox', { name: labels.mode })
  const precision = tool.getByRole('combobox', { name: labels.precision })
  const convert = button(labels.convert)
  const decodeSource = source(labels.polyline)
  await convert.press('Enter')
  await expect(decodeSource).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.required)
  await decodeSource.fill(polyline5)
  await convert.press('Enter')
  expect(JSON.parse(await output.inputValue())).toEqual(geometry)

  const geojson = await output.inputValue()
  async function expectDownload(filename: string, expectedContent: string) {
    const pending = page.waitForEvent('download')
    await button(workbench.download).press('Enter')
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(expectedContent)
  }
  await expectDownload('line.geojson', geojson)
  await precision.selectOption('6')
  await expect(output).toHaveCount(0)
  await button(workbench.example).press('Enter')
  await expect(decodeSource).toHaveValue(polyline6)
  expect(JSON.parse(await output.inputValue())).toEqual(geometry)

  await mode.selectOption('encode')
  const encodeSource = source(labels.geojson)
  await encodeSource.fill('{bad json}')
  await convert.press('Enter')
  await expect(encodeSource).toBeFocused()
  await expect(encodeSource).toHaveAttribute('aria-invalid', 'true')
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.invalidJson)
  await expect(output).toHaveCount(0)
  await encodeSource.fill(geojson)
  await convert.press('Enter')
  await expect(output).toHaveValue(polyline6)
  await button(workbench.copy).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(polyline6)
  await expectDownload('polyline.txt', polyline6)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await expectNoOverflow(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }
  await button(workbench.clear).press('Enter')
  await expect(encodeSource).toBeFocused()
  await expect(encodeSource).toHaveValue('')
  await expect(output).toHaveCount(0)
  await mode.selectOption('decode')
  await expect(decodeSource).toHaveValue(polyline6)
  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await page.reload()
    await expect(page.getByTestId(`view-${view}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  expect(apiRequests).toEqual([])
  expect(errors).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile search, conversion, validation and FAQ`, async ({ page }, info) => {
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
    await expect(link).toHaveAttribute('href', prefix + toolPath)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + toolPath)
    await expect(page.locator('main h1')).toHaveText(content.name)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', origin + prefix + toolPath)
    await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute('content', origin + '/og-image.png')
    await expect(page.locator('head meta[name="twitter:image"]')).toHaveAttribute('content', origin + '/og-image.png')

    const tool = page.locator(`[data-tool="${id}"]`)
    const source = tool.getByRole('textbox', { name: labels.polyline, exact: true })
    const output = tool.getByTestId('tool-output')
    await expect(source).toHaveAttribute('dir', 'ltr')
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(source).toHaveValue(polyline5)
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveAccessibleName(labels.geojson)
    expect(JSON.parse(await output.inputValue())).toEqual(geometry)
    await expectNoOverflow(page)
    if (rtl || locale === 'zh' || locale === 'hi') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }

    await source.fill('?=??')
    await expect(output).toHaveCount(0)
    await tool.getByRole('button', { name: labels.convert, exact: true }).click()
    const offset = await page.evaluate(lng => new Intl.NumberFormat(lng).format(2), locale)
    const message = labels.errors.character.replace('{offset}', offset)
    await expect(tool.getByRole('alert')).toHaveText(message)
    await expect(source).toBeFocused()
    await expect(source).toHaveAttribute('aria-invalid', 'true')
    await expect(source).toHaveAccessibleDescription(`${labels.decodeHint} ${message}`)
    const faq = content.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    expect(await page.getByRole('main').innerText()).not.toMatch(/encodedPolyline\.|tools\.encoded-polyline-converter\.|workbench\.|seo\./)
    await expectNoOverflow(page)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }
  })
}
