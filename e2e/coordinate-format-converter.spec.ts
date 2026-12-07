import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'coordinate-format-converter'
const route = '/tools/' + id
const decimal = '-33.85680000, 151.21530000'
const dms = '33° 51′ 24.480″ S, 151° 12′ 55.080″ E'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'))
  return { text: messages.coordinateFormat, content: messages.tools[id], workbench }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('desktop category and keyboard search, conversion in both directions, export, and saved views', async ({ page }, info) => {
  const { text, workbench } = messagesFor('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  const pageScripts: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/')) apiRequests.push(path)
    if (/^\/assets\/page-[\w-]+\.js$/.test(path)) pageScripts.push(path)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await category.press('Enter')
  await expect(category).toHaveAttribute('aria-expanded', 'true')
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').press('Enter')
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId('tool-card-' + id)
  const developerTools = visibleToolsConfig.find(group => group.id === 'developer')!.tools
  const cardIndex = developerTools.findIndex(tool => tool.id === id)
  expect(cardIndex).toBeGreaterThanOrEqual(0)
  for (let pageIndex = 0; pageIndex < Math.floor(cardIndex / 36); pageIndex++) {
    await page.getByRole('button', { name: 'Next', exact: true }).press('Enter')
  }
  await expect(card.getByRole('link')).toBeVisible()
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  expect(pageScripts).toEqual([])

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('DMS sexagesimal')
  await page.keyboard.press('ArrowDown')
  await expect(search.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === route)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  expect(pageScripts.length).toBeGreaterThan(0)

  const tool = page.locator(`[data-tool="${id}"]`)
  const latitude = tool.getByRole('textbox', { name: text.latitude, exact: true })
  const longitude = tool.getByRole('textbox', { name: text.longitude, exact: true })
  await latitude.fill('89.999999999999')
  await longitude.fill('−0,00000125')
  await longitude.press('Enter')
  await expect(tool.getByRole('textbox', { name: text.output.dms })).toHaveValue('90° 00′ 00.000″ N, 0° 00′ 00.005″ W')
  const directions = tool.getByRole('group', { name: text.direction })
  const reverseDirection = directions.getByRole('radio', { name: text.dmsToDecimal })
  await reverseDirection.press('Space')
  await expect(reverseDirection).toBeChecked()
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await latitude.fill('33 51 24.480 S')
  await longitude.fill('151°12\'55.08" E')
  await tool.getByRole('button', { name: text.convert }).press('Enter')
  await expect(tool.getByRole('textbox', { name: text.output.decimal })).toHaveValue(decimal)

  await tool.getByRole('button', { name: workbench.copy, exact: true }).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(decimal)
  const pendingDownload = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).press('Enter')
  const download = await pendingDownload
  expect(download.suggestedFilename()).toBe('coordinates.txt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(decimal)

  await longitude.fill('151 12 60 E')
  await longitude.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.parts)
  await expect(longitude).toBeFocused()
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await tool.getByRole('button', { name: workbench.example, exact: true }).press('Enter')
  await expect(tool.getByTestId('tool-output')).toHaveValue(decimal)
  await expect(tool.getByRole('alert')).toHaveCount(0)
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }
  await tool.getByRole('button', { name: workbench.clear, exact: true }).press('Enter')
  await expect(latitude).toBeFocused()
  await expect(latitude).toHaveValue('')
  await expect(longitude).toHaveValue('')
  await expect(reverseDirection).toBeChecked()
  await expect(tool.getByText(text.empty, { exact: true })).toBeVisible()
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)

  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId('view-' + view).click()
    await expect(card).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('view-' + view)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(card.locator(`a[href="/zh${route}"]`)).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, success, localized error and FAQ`, async ({ page }, info) => {
    const { text, content, workbench } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    const link = page.getByTestId('tool-card-' + id).locator(`a[href="${prefix + route}"]`)
    await expect(link).toHaveText(content.name)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + route)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', new RegExp('^' + locale + '_'))
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og-image\.png$/)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /\/og-image\.png$/)
    const tool = page.locator(`[data-tool="${id}"]`)
    const latitude = tool.getByRole('textbox', { name: text.latitude, exact: true })
    const longitude = tool.getByRole('textbox', { name: text.longitude, exact: true })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    const directions = tool.getByRole('group', { name: text.direction })
    for (const name of [text.decimalToDms, text.dmsToDecimal]) {
      const label = directions.getByText(name, { exact: true })
      await expect(label).toBeVisible()
      expect(await label.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
    }

    await latitude.fill(rtl ? '−٣٣٫٨٥٦٨' : '-33,8568')
    await longitude.fill(rtl ? '١٥١٫٢١٥٣' : '151.2153')
    await tool.getByRole('button', { name: text.convert, exact: true }).click()
    const output = tool.getByRole('textbox', { name: text.output.dms })
    await expect(output).toHaveValue(dms)
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(latitude).toHaveAttribute('dir', 'ltr')
    await checkWidth(page)
    if (locale === 'zh' || rtl) {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-success.png`), fullPage: true, animations: 'disabled' })
    }

    await longitude.fill('180.000000000001')
    await tool.getByRole('button', { name: text.convert, exact: true }).click()
    const error = text.errors.range.replaceAll('{limit}', '180')
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(longitude).toHaveAttribute('aria-invalid', 'true')
    await expect(longitude).toHaveAccessibleDescription(text.hint.decimal + ' ' + error)
    await expect(longitude).toBeFocused()
    await expect(output).toHaveCount(0)
    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    await checkWidth(page)
    expect(await page.getByRole('main').innerText()).not.toMatch(/coordinateFormat\.|tools\.coordinate-format-converter\.|workbench\.|seo\./)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(output).toHaveValue(dms)
  })
}
