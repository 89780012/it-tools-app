import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import JSZip from 'jszip'
import { locales, type Locale } from '../src/i18n/config'

const id = 'csv-splitter'
const path = `/tools/${id}`
const firstExample = 'id,item,notes\n001,Notebook,"blue, lined"\n002,Pen,black'
const secondExample = 'id,item,notes\n003,Labels,"fragile\nkeep dry"\n004,Tape,clear'

function readMessages(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.csvSplitter, content: messages.tools[id], shared }
}

async function dismissNoticeboard(page: Page) {
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

test('desktop keyboard search, favorites, local file, individual CSV, and ZIP', async ({ page }, info) => {
  const { text } = readMessages('en')
  const pageErrors: string[] = []
  const toolChunks: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) toolChunks.push(pathname)
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await dismissNoticeboard(page)
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(toolChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('CSV split by rows')
  await dialog.locator(`a[href="${path}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  expect(toolChunks).toHaveLength(1)

  const tool = page.locator(`[data-tool="${id}"]`)
  const file = tool.locator('input[type="file"]')
  const openFile = tool.getByRole('button', { name: text.file, exact: true })
  const input = tool.getByRole('textbox', { name: text.source, exact: true })
  const batchSize = tool.getByRole('textbox', { name: text.batchSize, exact: true })
  const submit = tool.getByRole('button', { name: text.split, exact: true })
  const preview = tool.getByRole('textbox', { name: text.preview, exact: true })
  const partSelect = tool.getByRole('combobox', { name: text.part, exact: true })

  await submit.press('Enter')
  await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(text.errors.empty)
  await file.setInputFiles({ name: 'wrong.csv', mimeType: 'text/csv', buffer: Buffer.from([255, 254, 0]) })
  await expect(tool.getByRole('alert')).toHaveText(text.errors.fileRead)
  await expect(openFile).toHaveAccessibleDescription(text.errors.fileRead)

  const source = '\uFEFFid;notes\r\n001;"a;b"\r\n002;"ligne\r\nsuivante"\r\n003;東京\r\n'
  const pendingPicker = page.waitForEvent('filechooser')
  await openFile.press('Enter')
  await (await pendingPicker).setFiles({ name: 'table.csv', mimeType: 'text/csv', buffer: Buffer.from(source) })
  await expect(openFile).toHaveAccessibleDescription('table.csv')
  await expect(input).toHaveValue(source.slice(1).replaceAll('\r\n', '\n'))
  await tool.getByRole('combobox', { name: text.delimiter, exact: true }).selectOption(';')
  await batchSize.fill('0')
  await submit.press('Enter')
  await expect(batchSize).toBeFocused()
  await expect(batchSize).toHaveAccessibleDescription(text.errors.batchSize)
  await batchSize.fill('2')
  await batchSize.press('Enter')
  await expect(preview).toHaveValue('id;notes\n001;"a;b"\n002;"ligne\nsuivante"')
  expect((await preview.boundingBox())!.x).toBeGreaterThan((await input.boundingBox())!.x)
  await partSelect.press('ArrowDown')
  await partSelect.press('Enter')
  await expect(preview).toHaveValue('id;notes\n003;東京')

  const pendingPart = page.waitForEvent('download')
  await tool.getByRole('button', { name: text.downloadPart, exact: true }).press('Enter')
  const partDownload = await pendingPart
  expect(partDownload.suggestedFilename()).toBe('part-002.csv')
  expect(readFileSync((await partDownload.path())!, 'utf8')).toBe('id;notes\r\n003;東京')

  const pendingZip = page.waitForEvent('download')
  await tool.getByRole('button', { name: text.downloadZip, exact: true }).press('Enter')
  const zipDownload = await pendingZip
  expect(zipDownload.suggestedFilename()).toBe('csv-parts.zip')
  const zip = await JSZip.loadAsync(readFileSync((await zipDownload.path())!))
  expect(Object.keys(zip.files)).toEqual(['part-001.csv', 'part-002.csv'])
  expect(await zip.file('part-001.csv')?.async('string')).toBe('id;notes\r\n001;"a;b"\r\n002;"ligne\r\nsuivante"')
  expect(await zip.file('part-002.csv')?.async('string')).toBe('id;notes\r\n003;東京')

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  await input.fill('header\n' + 'x\n'.repeat(10) + 'last')
  await expect(preview).toHaveCount(0)
  await batchSize.fill('11')
  await submit.click()
  await expect(preview).toHaveValue(`header\n${Array<string>(10).fill('x').join('\n')}`)
  await expect(tool.getByText(text.previewLimit, { exact: false })).toBeVisible()
  const pendingFull = page.waitForEvent('download')
  await tool.getByRole('button', { name: text.downloadPart, exact: true }).click()
  expect(readFileSync((await (await pendingFull).path())!, 'utf8')).toBe('header\r\n' + 'x\r\n'.repeat(10) + 'last')

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, output, error, and FAQ`, async ({ page }, info) => {
    const prefix = locale === 'en' ? '' : `/${locale}`
    const { text, content, shared } = readMessages(locale)
    const theme = locale === 'ar' || locale === 'hi' ? 'dark' : 'light'
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await dismissNoticeboard(page)
    if (locale === 'en' || locale === 'ar') {
      const scripts = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter((entry): entry is PerformanceResourceTiming => entry instanceof PerformanceResourceTiming)
        .filter(entry => new URL(entry.name).pathname.startsWith('/assets/') && entry.name.endsWith('.js'))
        .map(entry => ({ name: new URL(entry.name).pathname, encodedBytes: entry.encodedBodySize })))
      await info.attach(`${locale}-homepage-scripts`, { body: JSON.stringify(scripts), contentType: 'application/json' })
    }
    await page.getByTestId('tool-search').fill(content.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await page.getByRole('button', { name: content.faq[0].question, exact: true }).press('Enter')
    await expect(answer).toBeVisible()

    const tool = page.locator(`[data-tool="${id}"]`)
    const input = tool.getByRole('textbox', { name: text.source, exact: true })
    const preview = tool.getByRole('textbox', { name: text.preview, exact: true })
    const submit = tool.getByRole('button', { name: text.split, exact: true })
    await expect(tool.getByRole('button', { name: text.file, exact: true })).toBeVisible()
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await submit.click()
    await expect(preview).toHaveValue(firstExample)
    await tool.getByRole('combobox', { name: text.part, exact: true }).selectOption('1')
    await expect(preview).toHaveValue(secondExample)
    await expect(tool.getByText(text.summary.replace('{records}', '5').replace('{parts}', '3'), { exact: true })).toBeVisible()
    await expect(input).toHaveAttribute('dir', 'ltr')
    await expect(preview).toHaveAttribute('dir', 'ltr')
    expect((await preview.boundingBox())!.y).toBeGreaterThan((await input.boundingBox())!.y + (await input.boundingBox())!.height)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }

    await input.fill('id,note\n1,"open')
    await submit.click()
    await expect(tool.getByRole('alert')).toHaveText(text.errors.invalid)
    await expect(input).toHaveAccessibleDescription(`${text.hint} ${text.errors.invalid}`)
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(preview).toHaveCount(0)
    await expect(tool.getByRole('button', { name: text.downloadZip, exact: true })).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    await expect(input).toHaveValue('')
    await expect(tool.getByRole('alert')).toHaveCount(0)
  })
}
