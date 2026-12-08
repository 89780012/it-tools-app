import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'wav-file-inspector'
const route = '/tools/' + id
const formatChunk = Buffer.from('666d7420100000000100020080bb000000ee020004001000', 'hex')

function stereoFile(metadataChunks = 0, trailingBytes = 0) {
  const header = Buffer.from('RIFF\0\0\0\0WAVE', 'ascii')
  const data = Buffer.alloc(8 + 96000)
  data.write('data')
  data.writeUInt32LE(96000, 4)
  const junk = Buffer.from('4a554e4b01000000ff00', 'hex')
  const buffer = Buffer.concat([
    header, formatChunk, ...Array.from({ length: metadataChunks }, () => junk), data, Buffer.alloc(trailingBytes),
  ])
  buffer.writeUInt32LE(buffer.length - trailingBytes - 8, 4)
  return buffer
}

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'))
  const { categories } = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8'))
  return { text: messages.wavInspector, content: messages.tools[id], workbench, category: categories.image }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('desktop keyboard navigation, file picker, chunk pagination, export, and saved views', async ({ page }, info) => {
  const { text, workbench, category } = messagesFor('en')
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
  const mediaCategory = sidebar.getByTestId('sidebar-category-image')
  await expect(mediaCategory).toContainText(category)
  await mediaCategory.press('Enter')
  await expect(mediaCategory).toHaveAttribute('aria-expanded', 'true')
  const mediaTools = visibleToolsConfig.find(group => group.id === 'image')!.tools
  const previewLinks = mediaCategory.locator('..').locator('a[href*="/tools/"]')
  await expect(previewLinks).toHaveCount(8)
  expect(await previewLinks.evaluateAll(links => links.map(link => link.getAttribute('href'))))
    .toEqual(mediaTools.slice(0, 8).map(tool => tool.path))
  await sidebar.getByTestId('sidebar-browse-image').press('Enter')
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId('tool-card-' + id)
  await expect(card.getByRole('link')).toBeVisible()
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  expect(pageScripts).toEqual([])

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('RIFF WAVE audio header')
  await page.keyboard.press('ArrowDown')
  await expect(search.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === route)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  expect(pageScripts.length).toBeGreaterThan(0)

  const tool = page.locator(`[data-tool="${id}"]`)
  const choose = tool.getByRole('button', { name: text.chooseFile, exact: true })
  const pendingPicker = page.waitForEvent('filechooser')
  await choose.press('Enter')
  const picker = await pendingPicker
  await picker.setFiles({ name: 'stereo.wav', mimeType: 'audio/wav', buffer: stereoFile(13, 3) })
  const table = tool.getByRole('table', { name: text.chunkTable })
  await expect(table.getByRole('row')).toHaveCount(13)
  await expect(table.getByRole('rowheader', { name: '"data"' })).toHaveCount(0)
  const chunkPages = tool.getByRole('navigation', { name: text.chunkTable })
  await chunkPages.getByRole('button', { name: 'Next', exact: true }).press('Enter')
  const dataRow = table.getByRole('row', { name: /"data"/ })
  await expect(dataRow.getByRole('cell').first()).toHaveText('166')
  await expect(dataRow.getByRole('cell').last()).toHaveText('96,000')
  await expect(chunkPages.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await expect(tool.getByText(text.trailing.replace('{count}', '3'), { exact: true })).toBeVisible()

  const output = tool.getByRole('textbox', { name: text.report })
  const serialized = await output.inputValue()
  const report = JSON.parse(serialized)
  expect(report).toMatchObject({
    codec: 'pcm', channels: 2, sampleRateHz: 48000, bitsPerSample: 16,
    sampleFrames: 24000, durationSeconds: 0.5, dataBytes: 96000, trailingBytes: 3,
  })
  expect(report.chunks).toHaveLength(15)

  await tool.getByRole('button', { name: workbench.copy, exact: true }).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(serialized)
  const pendingDownload = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).press('Enter')
  const download = await pendingDownload
  expect(download.suggestedFilename()).toBe('wav-report.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(serialized)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }
  await tool.getByRole('button', { name: workbench.clear, exact: true }).press('Enter')
  await expect(choose).toBeFocused()
  await expect(tool.getByText(text.empty, { exact: true })).toBeVisible()
  await expect(output).toHaveCount(0)
  await tool.getByRole('button', { name: workbench.example, exact: true }).press('Enter')
  expect(JSON.parse(await output.inputValue())).toMatchObject({ sampleRateHz: 8000, durationSeconds: 1 })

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
  test(`${locale} mobile discovery, WAV inspection, localized error and FAQ`, async ({ page }, info) => {
    const { text, content, workbench, category } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await expect(page.getByTestId('category-image')).toHaveText(category)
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
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    const file = tool.locator('input[type="file"]')
    const choose = tool.getByRole('button', { name: text.chooseFile, exact: true })
    const output = tool.getByRole('textbox', { name: text.report })
    const table = tool.getByRole('table', { name: text.chunkTable })
    const fixture = stereoFile(1)
    await file.setInputFiles({ name: 'sample.wav', mimeType: 'audio/wav', buffer: fixture })
    await expect(output).toBeVisible()
    expect(JSON.parse(await output.inputValue())).toMatchObject({ sampleRateHz: 48000, durationSeconds: 0.5 })
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(table.getByRole('rowheader', { name: '"fmt "' })).toBeVisible()
    await expect(table.getByRole('rowheader', { name: '"data"' })).toBeVisible()
    expect(await table.evaluate(element => element.scrollWidth <= element.parentElement!.clientWidth + 1)).toBe(true)
    await checkWidth(page)
    if (locale === 'zh' || rtl) {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-success.png`), fullPage: true, animations: 'disabled' })
    }

    await file.setInputFiles({ name: 'sample.wav', mimeType: 'audio/wav', buffer: fixture.subarray(0, -1) })
    const error = text.errors.truncated.replace('{offset}', new Intl.NumberFormat(locale).format(4))
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(choose).toHaveAttribute('aria-invalid', 'true')
    const hint = text.hint.replace('{size}', new Intl.NumberFormat(locale).format(64))
      .replace('{chunks}', new Intl.NumberFormat(locale).format(256))
    await expect(choose).toHaveAccessibleDescription(hint + ' ' + error)
    await expect(output).toHaveCount(0)
    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    await checkWidth(page)
    expect(await page.getByRole('main').innerText()).not.toMatch(/wavInspector\.|tools\.wav-file-inspector\.|workbench\.|seo\./)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(tool.getByRole('alert')).toHaveCount(0)
    expect(JSON.parse(await output.inputValue())).toMatchObject({ sampleRateHz: 8000, durationSeconds: 1 })
  })
}
