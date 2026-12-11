import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'png-to-ico'
const path = `/tools/${id}`
const origin = 'https://www.toolkitpub.com'
const sample = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAYAAABr5z2BAAAAPElEQVR4nGNgoBb4Yh/3HxmTJI8uia4IrzwuSWIx5QZQ4gqiwoEozaQaQlJ0kqSZ2GglyxCSNKMbgk8NAGmRFNC1hOfkAAAAAElFTkSuQmCC', 'base64')
// A red default image and a separate blue animation frame.
const animated = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACGFjVEwAAAABAAAAALQt6aAAAAANSURBVHicY/jPwPAfAAUAAf+JmT0dAAAAGmZjVEwAAAAAAAAAAQAAAAEAAAAAAAAAAAABAAEAAFYq3zEAAAARZmRBVAAAAAF4nGNgYPj/HwADAgH/iRqADAAAAABJRU5ErkJggg==', 'base64')

function messages(locale: Locale) {
  const local = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8'))
  const core = JSON.parse(readFileSync(new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8'))
  return { labels: local.pngToIco, help: local.tools[id], shared: core.workbench }
}

async function checkViewport(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('finds the converter from the catalog and exports selected resolutions with alpha', async ({ page }, info) => {
  const { labels, help, shared } = messages('en')
  const apiRequests: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-image')
  await category.press('Enter')
  const preview = category.locator('..').locator('a[href^="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/qr-code-generator')
  await sidebar.getByTestId('sidebar-browse-image').press('Enter')
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('favicon.ico')
  await page.keyboard.press('ArrowDown')
  await expect(search.getByRole('link', { name: help.name })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)

  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const upload = tool.locator('input[type="file"]')
  const firstSize = tool.getByRole('checkbox', { name: '16 × 16' })
  await button(labels.convert).press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.missing)
  await expect(button(labels.choose)).toBeFocused()

  const chooser = page.waitForEvent('filechooser')
  await button(labels.choose).press('Enter')
  await (await chooser).setFiles({ name: 'sprite.png', mimeType: 'image/png', buffer: sample })
  const sizes = tool.getByRole('checkbox')
  for (const check of await sizes.all()) if (await check.isChecked()) await check.press('Space')
  await button(labels.convert).press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.sizes)
  await expect(firstSize).toBeFocused()
  await expect(firstSize).toHaveAccessibleDescription(labels.errors.sizes)

  await tool.getByRole('checkbox', { name: '256 × 256' }).check()
  await firstSize.check()
  await button(labels.convert).press('Enter')
  await expect(tool.getByRole('status')).toContainText('16 × 12')
  const images = tool.getByRole('group', { name: labels.previews }).locator('img')
  await expect(images).toHaveCount(2)
  await expect.poll(() => images.evaluateAll(items => items.map(item => (item as HTMLImageElement).naturalWidth))).toEqual([16, 256])

  const pendingDownload = page.waitForEvent('download')
  await button(labels.download).press('Enter')
  const download = await pendingDownload
  expect(download.suggestedFilename()).toBe('favicon.ico')
  const ico = readFileSync(await download.path())
  expect(ico.subarray(0, 6)).toEqual(Buffer.from([0, 0, 1, 0, 2, 0]))
  let offset = 38
  const pngs: string[] = []
  for (const [index, size] of [16, 256].entries()) {
    const entry = 6 + index * 16
    expect(ico[entry]).toBe(size % 256)
    expect(ico[entry + 1]).toBe(size % 256)
    expect(ico.readUInt16LE(entry + 6)).toBe(32)
    expect(ico.readUInt32LE(entry + 12)).toBe(offset)
    const end = offset + ico.readUInt32LE(entry + 8)
    const png = ico.subarray(offset, end)
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size])
    pngs.push(png.toString('base64'))
    offset = end
  }
  expect(offset).toBe(ico.length)
  const icoWidth = await page.evaluate(async data => {
    const image = new Image()
    image.src = `data:image/x-icon;base64,${data}`
    await image.decode()
    return image.naturalWidth
  }, ico.toString('base64'))
  expect([16, 256]).toContain(icoWidth)
  expect(await page.evaluate(async encoded => {
    const image = new Image()
    image.src = `data:image/png;base64,${encoded}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 16
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, 16, 16).data
    return { top: pixels[3], bottom: pixels[(15 * 16) * 4 + 3], hasOpaquePixel: pixels.some((value, i) => i % 4 === 3 && value === 255) }
  }, pngs[0])).toEqual({ top: 0, bottom: 0, hasOpaquePixel: true })

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkViewport(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  await upload.setInputFiles({ name: 'poster.apng', mimeType: 'image/apng', buffer: animated })
  await expect(button(labels.download)).toHaveCount(0)
  await button(labels.convert).press('Enter')
  await expect(images).toHaveCount(2)
  expect(await images.first().evaluate(async image => {
    await (image as HTMLImageElement).decode()
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')!
    context.drawImage(image as HTMLImageElement, 0, 0)
    return [...context.getImageData(0, 0, 1, 1).data]
  })).toEqual([255, 0, 0, 255])

  await upload.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: sample.subarray(0, 33) })
  await button(labels.convert).press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.decode)
  await button(shared.clear).press('Enter')
  await expect(button(labels.choose)).toBeFocused()
  await expect(tool.getByText('broken.png')).toHaveCount(0)
  await expect(tool.getByRole('status')).toHaveText(labels.empty)
  await expect(tool.getByRole('checkbox', { name: '48 × 48' })).toBeChecked()
  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await page.reload()
    await expect(page.getByTestId(`view-${view}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile search, preview, validation and FAQ`, async ({ page }, info) => {
    const { labels, help, shared } = messages(locale)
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
    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    const sizes = tool.getByRole('group', { name: labels.previews }).locator('img')
    await expect.poll(() => sizes.evaluateAll(items => items.map(item => (item as HTMLImageElement).naturalWidth))).toEqual([16, 32, 48, 256])
    await expect(tool.getByRole('button', { name: labels.download })).toBeVisible()
    const faq = help.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByText(help.introduction, { exact: true })).toBeVisible()
    for (const step of help.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    await expect(tool).not.toContainText('pngToIco.')
    await checkViewport(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })

    await tool.locator('input[type="file"]').setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('invalid') })
    await tool.getByRole('button', { name: labels.convert, exact: true }).click()
    const choose = tool.getByRole('button', { name: labels.choose, exact: true })
    await expect(choose).toBeFocused()
    await expect(choose).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByRole('alert')).toHaveText(labels.errors.png)
    await expect(sizes).toHaveCount(0)
    if (rtl) await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), animations: 'disabled' })
  })
}
