import { readFileSync } from 'node:fs'
import { expect, test, type Download, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'png-pixel-diff'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/png-pixel-diff-additions/en.json')
type WorkbenchMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, pngPixelDiff: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as WorkbenchMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id],
    reference: button(t.reference), candidate: button(t.candidate), compare: button(t.compare),
    tolerance: tool.getByRole('textbox', { name: t.tolerance, exact: true }),
    files: tool.locator('input[type=file]'), status: tool.getByTestId('png-diff-status'),
    metrics: tool.getByTestId('png-diff-metrics'), bounds: tool.getByTestId('png-diff-bounds'),
    mask: tool.getByRole('img', { name: t.maskAlt, exact: true }), alert: tool.getByRole('alert'),
  }
}

async function makePng(page: Page, name: string, width: number, height: number, change = false) {
  const base64 = await page.evaluate(({ width, height, change }) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#556677'
    ctx.fillRect(0, 0, width, height)
    if (change) ctx.clearRect(1, 0, 1, 1)
    return canvas.toDataURL('image/png').split(',')[1]
  }, { width, height, change })
  return { name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
}

async function readMask(page: Page, download: Download) {
  const bytes = readFileSync(await download.path()).toString('base64')
  return page.evaluate(async data => {
    const bytes = Uint8Array.from(atob(data), byte => byte.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    return { width: canvas.width, height: canvas.height, pixels: [...ctx.getImageData(0, 0, canvas.width, canvas.height).data] }
  }, bytes)
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
})

test('compares local PNG uploads, verifies the downloaded mask and copies the JSON report', async ({ page }) => {
  const apiCalls: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiCalls.push(request.url())
  })
  await page.goto(route)
  const f = controls(page)
  await expect(f.status).toHaveText(f.t.waiting)
  const before = await makePng(page, 'référence.png', 2, 2)
  const after = await makePng(page, 'candidate.png', 2, 2, true)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), f.reference.press('Enter')])
  await chooser.setFiles(before)
  await f.files.nth(1).setInputFiles(after)
  await expect(f.reference).toHaveAccessibleDescription(/référence\.png$/)
  await f.tolerance.press('Enter')
  await expect(f.status).toHaveText(f.t.ready)
  await expect(f.metrics).toContainText('1 / 4')
  await expect(f.metrics).toContainText('25%')
  await expect(f.bounds).toContainText('x: 1, y: 0')
  await expect(f.bounds).toContainText('1 × 1')
  await expect(f.mask).toBeVisible()

  const [png] = await Promise.all([page.waitForEvent('download'), f.button(f.t.downloadMask).press('Enter')])
  expect(png.suggestedFilename()).toBe('pixel-diff.png')
  expect(await readMask(page, png)).toEqual({
    width: 2, height: 2,
    pixels: [0, 0, 0, 0, 255, 0, 128, 255, 0, 0, 0, 0, 0, 0, 0, 0],
  })

  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(clipboard)).toEqual({
    width: 2, height: 2, tolerance: 0, changedPixels: 1, totalPixels: 4, changedRatio: 0.25,
    bounds: { x: 1, y: 0, width: 1, height: 1 },
  })
  const [json] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).press('Enter')])
  expect(json.suggestedFilename()).toBe('pixel-diff.json')
  expect(readFileSync(await json.path(), 'utf8')).toBe(clipboard)

  await f.tolerance.fill('255')
  await expect(f.metrics).toHaveCount(0)
  await f.tolerance.press('Enter')
  await expect(f.status).toHaveText(f.t.identical)
  await expect(f.metrics).toContainText('0 / 4')
  await expect(f.metrics).toContainText(f.t.noBounds)
  await expect(f.mask).toHaveCount(0)
  const [emptyMask] = await Promise.all([page.waitForEvent('download'), f.button(f.t.downloadMask).press('Enter')])
  expect((await readMask(page, emptyMask)).pixels).toEqual(Array(16).fill(0))

  await f.button(f.w.clear).press('Enter')
  await expect(f.reference).toBeFocused()
  await expect(f.tool.getByText(f.t.noFile, { exact: true })).toHaveCount(2)
  await expect(f.tolerance).toHaveValue('0')
  await expect(f.status).toHaveText(f.t.waiting)
  expect(apiCalls).toEqual([])
})

test('focuses missing or invalid inputs and can recover with a new file', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.compare.click()
  await expect(f.alert).toHaveText(f.t.errors.missingReference)
  await expect(f.reference).toBeFocused()
  const reference = await makePng(page, 'reference.png', 2, 2)
  await f.files.first().setInputFiles(reference)
  await f.compare.click()
  await expect(f.alert).toHaveText(f.t.errors.missingCandidate)
  await expect(f.candidate).toBeFocused()

  await f.files.nth(1).setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') })
  await f.compare.click()
  await expect(f.alert).toHaveText(f.t.errors.invalidImage)
  await expect(f.candidate).toBeFocused()
  await expect(f.candidate).toHaveAttribute('aria-invalid', 'true')
  await expect(f.candidate).toHaveAccessibleDescription(/broken\.png This file could not be read as a valid PNG\./)
  await expect(f.metrics).toHaveCount(0)

  await f.files.nth(1).setInputFiles(await makePng(page, 'different-size.png', 3, 2))
  await f.compare.click()
  await expect(f.alert).toHaveText(f.t.errors.dimensions)
  await expect(f.candidate).toBeFocused()
  await expect(f.metrics).toHaveCount(0)

  await f.files.nth(1).setInputFiles(reference)
  await f.compare.click()
  await expect(f.status).toHaveText(f.t.identical)
  await expect(f.alert).toHaveCount(0)
  await expect(f.candidate).not.toHaveAttribute('aria-invalid', 'true')
})

test('a cleared comparison cannot replace the next result', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer
    File.prototype.arrayBuffer = async function (this: File) {
      if (this.name === 'delayed.png') {
        document.body.dataset.delayedRead = 'started'
        await new Promise<void>(resolve => document.addEventListener('resume-png-read', () => resolve(), { once: true }))
        document.body.dataset.delayedRead = 'resumed'
      }
      return read.call(this)
    }
  })
  await f.files.first().setInputFiles(await makePng(page, 'delayed.png', 2, 2))
  await f.files.nth(1).setInputFiles(await makePng(page, 'candidate.png', 2, 2))
  await f.compare.click()
  await expect(f.status).toHaveText(f.t.comparing)
  await expect(page.locator('body')).toHaveAttribute('data-delayed-read', 'started')
  await f.button(f.w.clear).click()
  await expect(f.status).toHaveText(f.t.waiting)
  await f.button(f.w.example).press('Enter')
  await expect(f.compare).toBeFocused()
  await f.compare.press('Enter')
  await expect(f.status).toHaveText(f.t.ready)
  await page.evaluate(() => document.dispatchEvent(new Event('resume-png-read')))
  await expect(page.locator('body')).toHaveAttribute('data-delayed-read', 'resumed')
  await expect(f.metrics).toContainText('316 / 11,264')
  await expect(f.alert).toHaveCount(0)
})

test('finds the tool in the image catalog, localized search, favorites and recent tools', async ({ page }) => {
  await page.goto('/zh')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-image')
  if (await category.getAttribute('aria-expanded') === 'false') await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-image').click()
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  const link = card.getByRole('link')
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('tool-search').fill('截图对比')
  await expect(page.locator('[data-testid^="tool-card-"]').first()).toHaveAttribute('data-testid', `tool-card-${id}`)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('视觉回归')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="/zh${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(link).toHaveAttribute('href', route)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(link).toHaveAttribute('href', `/zh${route}`)
})

test('renders localized controls, errors, results and expanded FAQ in all 12 languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    await page.goto(locale === 'en' ? route : `/${locale}${route}`)
    const f = controls(page, locale)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1 })).toHaveText(f.guide.name)
    await expect(f.status).toHaveText(f.t.waiting)
    await f.button(f.w.example).click()
    await expect(f.compare).toBeFocused()
    await f.tolerance.fill('256')
    await f.compare.click()
    await expect(f.alert).toHaveText(f.t.errors.tolerance)
    await expect(f.tolerance).toBeFocused()
    await expect(f.tolerance).toHaveAccessibleDescription(`${f.t.toleranceHint} ${f.t.errors.tolerance}`)
    await f.tolerance.fill(locale === 'ar' ? '٠' : locale === 'hi' ? '०' : '0')
    await f.tolerance.press('Enter')
    await expect(f.status).toHaveText(f.t.ready)
    await expect(f.tolerance).toHaveCSS('direction', 'ltr')
    await expect(f.bounds).toHaveCSS('direction', 'ltr')
    const number = new Intl.NumberFormat(locale)
    await expect(f.metrics).toContainText(`${number.format(316)} / ${number.format(11264)}`)
    await expect(f.mask).toBeVisible()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = page.getByRole('button', { name: f.guide.faq[0].question, exact: true })
    await expect(faq).toHaveAttribute('aria-expanded', 'false')
    await faq.press('Enter')
    await expect(faq).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(f.guide.faq[0].answer, { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (['ar', 'zh', 'hi'].includes(locale)) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-390.png`), fullPage: true })
    }
  }
  expect(errors).toEqual([])
})

test('keeps comparison and exports reachable on narrow screens, in landscape and in both themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.compare).toBeFocused()
  await f.compare.press('Enter')
  await expect(f.mask).toBeVisible()
  for (const [width, height] of [[320, 844], [680, 360], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    if (width === 320) await expect(f.compare).toBeInViewport({ ratio: 1 })
    const input = (await f.compare.boundingBox())!
    const output = (await f.metrics.boundingBox())!
    if (width < 1000) expect(output.y).toBeGreaterThan(input.y + input.height)
    else expect(output.x).toBeGreaterThan(input.x + input.width)
    for (const theme of width === 680 ? ['Light'] : ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.getByRole('menu')).toBeHidden()
      await expect(page.locator('html')).toHaveClass(new RegExp(theme.toLowerCase()))
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await f.button(f.t.downloadMask).click({ trial: true })
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true })
    }
  }
})
