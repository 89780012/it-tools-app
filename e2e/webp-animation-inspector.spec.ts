import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { WEBP_EXAMPLE, WEBP_MAX_BYTES, WEBP_MAX_FRAMES } from '../src/lib/webp-animation-inspector'

const id = 'webp-animation-inspector'
const path = `/tools/${id}`
const origin = 'https://www.toolkitpub.com'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8'))
  const shared = JSON.parse(readFileSync(new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8'))
  return { labels: messages.webpAnimation, help: messages.tools[id], workbench: shared.workbench }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('desktop category and keyboard search, real file, clipboard, download and themes', async ({ page }, info) => {
  const { labels, workbench } = messagesFor('en')
  const apiRequests: string[] = []
  const pageErrors: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url())
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')

  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const images = sidebar.getByTestId('sidebar-category-image')
  await images.press('Enter')
  const preview = images.locator('..').locator('a[href^="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/qr-code-generator')
  await sidebar.getByTestId('sidebar-browse-image').press('Enter')
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('ANMF')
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
  const upload = tool.locator('input[type="file"]')
  const output = tool.getByTestId('tool-output')
  const table = tool.getByRole('table', { name: labels.timeline })
  const chooser = page.waitForEvent('filechooser')
  await button(labels.choose).press('Enter')
  await (await chooser).setFiles({ name: 'clip.webp', mimeType: 'image/webp', buffer: Buffer.from(WEBP_EXAMPLE, 'base64') })
  await expect(table.getByRole('columnheader', { name: labels.start, exact: true })).toBeVisible()
  const frames = table.locator('tbody').getByRole('row')
  await expect(frames).toHaveCount(3)
  await expect(frames.nth(2).getByRole('cell', { name: '400', exact: true })).toBeVisible()
  await expect(tool.getByText('clip.webp', { exact: true })).toBeVisible()
  const value = await output.inputValue()
  expect(JSON.parse(value)).toMatchObject({
    kind: 'animated',
    canvas: { width: 8, height: 8 },
    animation: { durationMs: 600, loopCount: 2, backgroundRgba: '#ffffffff' },
  })
  await button(workbench.copy).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
  const pending = page.waitForEvent('download')
  await button(workbench.download).press('Enter')
  const download = await pending
  expect(download.suggestedFilename()).toBe('webp-report.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(value)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  await upload.setInputFiles({ name: 'large.webp', mimeType: 'image/webp', buffer: Buffer.alloc(WEBP_MAX_BYTES + 1) })
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.size.replace('{size}', '16'))
  await expect(button(labels.choose)).toBeFocused()
  await expect(output).toHaveCount(0)

  const still = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 12
    canvas.height = 7
    const context = canvas.getContext('2d')!
    context.fillStyle = 'red'
    context.fillRect(0, 0, 12, 7)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp'))
    return [...new Uint8Array(await blob!.arrayBuffer())]
  })
  await upload.setInputFiles({ name: 'still.webp', mimeType: 'image/webp', buffer: Buffer.from(still) })
  await expect(tool.getByRole('status').filter({ hasText: labels.still })).toContainText('still.webp')
  await expect(table).toHaveCount(0)
  expect(JSON.parse(await output.inputValue())).toMatchObject({ kind: 'still', canvas: { width: 12, height: 7 }, image: { codec: 'VP8' } })
  await button(workbench.clear).press('Enter')
  await expect(button(labels.choose)).toBeFocused()
  await expect(output).toHaveCount(0)
  await expect(tool.getByText(labels.empty)).toBeVisible()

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
  test(`${locale} mobile catalog, example, malformed file and FAQ`, async ({ page }, info) => {
    const { labels, help, workbench } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(help.name)
    const link = page.getByTestId(`tool-card-${id}`).getByRole('link')
    await expect(link).toHaveAttribute('href', prefix + path)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + path)
    await expect(page.locator('main h1')).toHaveText(help.name)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + prefix + path)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', origin + '/og-image.png')
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', origin + '/og-image.png')

    const tool = page.locator(`[data-tool="${id}"]`)
    const choose = tool.getByRole('button', { name: labels.choose, exact: true })
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    const timeline = tool.getByRole('region', { name: labels.timeline })
    await expect(timeline.getByRole('columnheader', { name: labels.duration, exact: true })).toBeVisible()
    const rows = timeline.locator('tbody').getByRole('row')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(0)).toContainText(labels.replace)
    await expect(rows.nth(1)).toContainText(labels.alphaBlend)
    expect(await timeline.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true)
    const output = tool.getByRole('textbox', { name: labels.report })
    await expect(output).toHaveAttribute('dir', 'ltr')
    expect(JSON.parse(await output.inputValue()).animation.durationMs).toBe(600)
    await checkWidth(page)

    const faq = page.getByRole('button', { name: help.faq[0].question, exact: true })
    const answer = page.getByText(help.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await faq.press('Enter')
    await expect(faq).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByText(help.introduction, { exact: true })).toBeVisible()
    for (const step of help.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-report.png`), fullPage: true, animations: 'disabled' })

    await tool.locator('input[type="file"]').setInputFiles({
      name: 'broken.webp', mimeType: 'image/webp', buffer: Buffer.from(WEBP_EXAMPLE, 'base64').subarray(0, -2),
    })
    await expect(tool.getByRole('alert')).toHaveText(labels.errors.riffLength)
    await expect(choose).toBeFocused()
    await expect(choose).toHaveAttribute('aria-describedby', new RegExp(`${id}-error`))
    await expect(output).toHaveCount(0)
    await checkWidth(page)
    if (rtl) await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), animations: 'disabled' })
  })
}

test('paginates the maximum frame count while exporting and retaining every frame', async ({ page }) => {
  const source = Buffer.from(WEBP_EXAMPLE, 'base64')
  const header = Buffer.from(source.subarray(0, 44))
  const frame = source.subarray(44, 94)
  const file = Buffer.concat([header, ...Array<Buffer>(WEBP_MAX_FRAMES).fill(frame)])
  file.writeUInt32LE(file.length - 8, 4)
  await page.goto(path)
  const tool = page.locator(`[data-tool="${id}"]`)
  await tool.locator('input[type="file"]').setInputFiles({ name: '500-frames.webp', mimeType: 'image/webp', buffer: file })
  const rows = tool.getByRole('table').locator('tbody').getByRole('row')
  await expect(rows).toHaveCount(20)
  await expect(rows.first().getByRole('rowheader')).toHaveText('1')
  const navigation = tool.getByRole('navigation', { name: 'Frame timeline' })
  await navigation.getByRole('button', { name: 'Next', exact: true }).press('Enter')
  await expect(rows.first().getByRole('rowheader')).toHaveText('21')
  const data = JSON.parse(await tool.getByTestId('tool-output').inputValue())
  expect(data.animation.durationMs).toBe(100000)
  expect(data.frames).toHaveLength(WEBP_MAX_FRAMES)
  expect(data.frames.at(-1)).toMatchObject({ index: 500, startMs: 99800 })
  await navigation.getByRole('button', { name: 'Previous', exact: true }).press('Enter')
  await expect(rows.first().getByRole('rowheader')).toHaveText('1')
})
