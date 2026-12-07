import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { PNG_EXAMPLE } from '../src/lib/png-chunk-inspector'

const id = 'png-chunk-inspector'
const route = '/tools/' + id

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'))
  return { text: messages.pngChunkInspector, content: messages.tools[id], workbench }
}

function file(name: string, bytes: Uint8Array) {
  return { name, mimeType: 'image/png', buffer: Buffer.from(bytes) }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width + 1,
  )
}

test('desktop category, keyboard search, file chooser, CRC mismatch and export', async ({ page, request }, info) => {
  const { text, content, workbench } = messagesFor('en')
  const errors: string[] = []
  const apiRequests: string[] = []
  const routeChunks: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) routeChunks.push(pathname)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-image').click()
  await expect(sidebar.getByTestId('sidebar-category-image').locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-image').click()
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId('tool-card-' + id)
  await expect(card.getByRole('link')).toHaveText(content.name)
  await card.getByRole('button').click()
  expect(routeChunks).toEqual([])

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('APNG CRC-32')
  await page.keyboard.press('ArrowDown')
  await expect(search.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === route)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  const tool = page.locator(`[data-tool="${id}"]`)
  const choose = tool.getByRole('button', { name: text.chooseFile })
  const report = tool.getByRole('textbox', { name: text.report })
  const table = tool.getByRole('table')

  const pendingChooser = page.waitForEvent('filechooser')
  await choose.press('Enter')
  const chooser = await pendingChooser
  const damaged = PNG_EXAMPLE.slice()
  damaged[62] ^= 1
  await chooser.setFiles(file('export.png', damaged))
  await expect(tool.getByText('export.png', { exact: true })).toBeVisible()
  await expect(tool.getByText('CRC mismatches: 1', { exact: true })).toBeVisible()
  await expect(table.getByRole('row', { name: /tEXt/ })).toContainText('F6A35C34')
  await expect(table.getByRole('row', { name: /tEXt/ })).toContainText('F6A35C35')

  const copy = tool.getByRole('button', { name: workbench.copy, exact: true })
  await copy.press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await report.inputValue())
  const pendingDownload = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).press('Enter')
  const download = await pendingDownload
  expect(download.suggestedFilename()).toBe('png-chunks.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(await report.inputValue())
  expect(JSON.parse(await report.inputValue())).toMatchObject({ crcMismatches: 1, trailingBytes: 0 })

  const extraChunks = Array.from({ length: 20 }, () => PNG_EXAMPLE.subarray(33, 63))
  const many = Buffer.concat([PNG_EXAMPLE.subarray(0, 63), ...extraChunks, PNG_EXAMPLE.subarray(63)])
  await tool.locator('input[type="file"]').setInputFiles(file('many.png', many))
  await expect(table.getByRole('row')).toHaveCount(21)
  await expect(table.getByRole('rowheader', { name: 'IEND' })).toHaveCount(0)
  expect(JSON.parse(await report.inputValue()).chunks).toHaveLength(24)
  await tool.getByRole('button', { name: 'Next', exact: true }).press('Enter')
  await expect(table.getByRole('row')).toHaveCount(5)
  await expect(table.getByRole('rowheader', { name: 'IEND' })).toBeVisible()

  await tool.getByRole('button', { name: workbench.example }).press('Enter')
  await expect(table.getByRole('rowheader', { name: 'IHDR' })).toBeVisible()
  expect(routeChunks.length).toBeGreaterThan(0)
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp('\\b' + theme.toLowerCase() + '\\b'))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }
  const image = await request.get('/og-image.png')
  expect(image.ok()).toBe(true)
  expect(image.headers()['content-type']).toContain('image/png')

  await tool.getByRole('button', { name: workbench.clear }).press('Enter')
  await expect(choose).toBeFocused()
  await expect(report).toHaveCount(0)
  await expect(tool.getByText(text.empty, { exact: true })).toBeVisible()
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
  await expect(card.locator('a[href="/zh' + route + '"]')).toBeVisible()
  expect(errors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, PNG result, truncated file and FAQ`, async ({ page }, info) => {
    const { text, content, workbench } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    const number = new Intl.NumberFormat(locale)
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    const link = page.getByTestId('tool-card-' + id).locator(`a[href="${prefix + route}"]`)
    await expect(link).toHaveText(content.name)
    await link.press('Enter')
    await expect(page).toHaveURL(url => url.pathname === prefix + route)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', new RegExp('^' + locale + '_'))
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og-image\.png$/)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /\/og-image\.png$/)

    const tool = page.locator(`[data-tool="${id}"]`)
    const fileInput = tool.locator('input[type="file"]')
    const choose = tool.getByRole('button', { name: text.chooseFile })
    const report = tool.getByRole('textbox', { name: text.report })
    const region = tool.getByRole('region', { name: text.chunkTable })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)

    await fileInput.setInputFiles(file('sample.png', PNG_EXAMPLE))
    await expect(tool.getByText(text.allMatch, { exact: true })).toBeVisible()
    await expect(region.getByRole('rowheader', { name: 'IDAT' })).toBeVisible()
    await expect(report).toHaveAttribute('dir', 'ltr')
    expect(JSON.parse(await report.inputValue()).header).toMatchObject({ width: 2, height: 1, bitDepth: 8 })
    expect(await region.evaluate(node => node.scrollWidth > node.clientWidth)).toBe(true)
    await region.focus()
    await expect(region).toBeFocused()
    await region.press(rtl ? 'ArrowLeft' : 'ArrowRight')
    await expect.poll(() => region.evaluate(node => Math.abs(node.scrollLeft))).toBeGreaterThan(0)
    await checkWidth(page)
    if (rtl || locale === 'zh') {
      await region.evaluate(node => { node.scrollLeft = 0 })
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-success.png`), fullPage: true, animations: 'disabled' })
    }

    await fileInput.setInputFiles(file('truncated.png', PNG_EXAMPLE.slice(0, -1)))
    const error = text.errors.truncated.replace('{offset}', number.format(92))
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(choose).toHaveAttribute('aria-invalid', 'true')
    await expect(choose).toHaveAccessibleDescription(text.hint.replace('{size}', number.format(10))
      .replace('{chunks}', number.format(1000)) + ' ' + error)
    await expect(report).toHaveCount(0)
    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    expect(await page.getByRole('main').innerText()).not.toMatch(/pngChunkInspector\.|tools\.png-chunk-inspector\.|workbench\.|seo\./)
    await checkWidth(page)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }

    await tool.getByRole('button', { name: workbench.example }).click()
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(tool.getByText(text.exampleFile, { exact: true })).toBeVisible()
    await expect(report).toHaveValue(/"crcMismatches": 0/)
  })
}
