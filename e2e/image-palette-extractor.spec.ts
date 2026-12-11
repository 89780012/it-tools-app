import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'image-palette-extractor'
const path = `/tools/${id}`

function messages(locale: Locale) {
  const local = JSON.parse(readFileSync(new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8'))
  const shared = JSON.parse(readFileSync(new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8'))
  return { labels: local.imagePaletteExtractor, help: local.tools[id], shared: shared.workbench }
}

async function checkViewport(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

async function image(page: Page, name: string, mimeType: string, width: number, height: number, fill: 'split' | 'black' | 'none') {
  const uri = await page.evaluate(({ mimeType, width, height, fill }) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')!
    if (fill === 'split') {
      context.fillStyle = '#FF0000'
      context.fillRect(0, 0, 3, 2)
      context.fillStyle = '#0000FF'
      context.fillRect(3, 0, 1, 2)
    }
    if (fill === 'black') context.fillRect(0, 0, width, height)
    return canvas.toDataURL(mimeType, 1)
  }, { mimeType, width, height, fill })
  expect(uri).toMatch(new RegExp(`^data:${mimeType};base64,`))
  return { name, mimeType, buffer: Buffer.from(uri.split(',')[1], 'base64') }
}

test('finds the palette in the full category and exports RGB swatches using the keyboard', async ({ page }, info) => {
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
  const previewLinks = category.locator('..').locator('a[href^="/tools/"]')
  await expect(previewLinks).toHaveCount(8)
  await expect(previewLinks.first()).toHaveAttribute('href', '/tools/qr-code-generator')
  await sidebar.getByTestId('sidebar-browse-image').press('Enter')
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('dominant colors')
  const resultLink = dialog.locator(`a[href="${path}"]`)
  await expect(resultLink).toContainText(help.name)
  await page.keyboard.press('ArrowDown')
  await expect(resultLink).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)

  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const choose = button(labels.choose)
  const extract = button(labels.extract)
  const output = tool.getByRole('textbox', { name: labels.css })
  const upload = tool.locator('input[type="file"]')
  const swatches = tool.getByRole('list', { name: labels.palette }).getByRole('listitem')
  await extract.press('Enter')
  await expect(choose).toBeFocused()
  await expect(choose).toHaveAccessibleDescription(new RegExp(labels.errors.missing.replace('.', '\\.')))

  const sample = await image(page, 'two-colors.png', 'image/png', 6, 2, 'split')
  const picker = page.waitForEvent('filechooser')
  await choose.press('Enter')
  await (await picker).setFiles(sample)
  await extract.press('Enter')
  await expect(swatches).toHaveText(['#FF000075%', '#0000FF25%'])
  await expect(tool.getByRole('img', { name: labels.preview })).toBeVisible()
  const css = ':root {\n  --image-color-1: #FF0000;\n  --image-color-2: #0000FF;\n}\n'
  await expect(output).toHaveValue(css)
  await button(shared.copy).press('Enter')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(css)
  const saved = page.waitForEvent('download')
  await button(shared.download).press('Enter')
  const download = await saved
  expect(download.suggestedFilename()).toBe('palette.css')
  expect(readFileSync(await download.path(), 'utf8')).toBe(css)

  await button(shared.example).press('Enter')
  const count = tool.getByRole('combobox', { name: labels.colors })
  await expect(swatches).toHaveCount(5)
  await count.press('Home')
  await expect(count).toHaveValue('2')
  await expect(swatches).toHaveCount(0)
  await extract.press('Enter')
  await expect(swatches).toHaveCount(2)
  await button(shared.example).press('Enter')
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkViewport(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  for (const [name, type] of [['solid.jpg', 'image/jpeg'], ['solid.webp', 'image/webp']]) {
    await upload.setInputFiles(await image(page, name, type, 400, 200, 'black'))
    await extract.press('Enter')
    await expect(swatches).toHaveText(['#000000100%'])
    const thumbnail = tool.getByRole('img', { name: labels.preview })
    await expect.poll(() => thumbnail.evaluate(img => [(img as HTMLImageElement).naturalWidth, (img as HTMLImageElement).naturalHeight]))
      .toEqual([256, 128])
  }

  const invalidFiles = [
    [await image(page, 'transparent.png', 'image/png', 4, 4, 'none'), labels.errors.transparent],
    [await image(page, 'too-wide.png', 'image/png', 4097, 1, 'black'), labels.errors.dimensions.replace('{imageSide}', '4,096')],
    [{ ...sample, buffer: sample.buffer.subarray(0, 12) }, labels.errors.decode],
  ] as const
  for (const [source, error] of invalidFiles) {
    await upload.setInputFiles(source)
    await extract.press('Enter')
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(choose).toBeFocused()
    await expect(output).toHaveCount(0)
  }
  await button(shared.clear).press('Enter')
  await expect(choose).toBeFocused()
  await expect(count).toHaveValue('6')
  await expect(tool.getByRole('status')).toHaveText(labels.empty)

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
  test(`${locale} mobile catalog search, palette, validation and FAQ`, async ({ page }, info) => {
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
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${rtl ? 'dark' : 'light'}\\b`))

    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await expect(tool.getByRole('list', { name: labels.palette }).getByRole('listitem')).toHaveCount(5)
    await expect(tool.getByRole('textbox', { name: labels.css })).toHaveValue(/--image-color-1: #[A-F0-9]{6}/)
    const faq = help.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByText(help.introduction, { exact: true })).toBeVisible()
    for (const step of help.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    await expect(tool).not.toContainText(/imagePaletteExtractor\.|workbench\./)
    await checkViewport(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-palette.png`), fullPage: true, animations: 'disabled' })

    await tool.locator('input[type="file"]').setInputFiles({
      name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('not an image'),
    })
    await tool.getByRole('button', { name: labels.extract, exact: true }).click()
    const choose = tool.getByRole('button', { name: labels.choose, exact: true })
    await expect(choose).toBeFocused()
    await expect(choose).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByRole('alert')).toHaveText(labels.errors.format)
    await expect(tool.getByRole('textbox', { name: labels.css })).toHaveCount(0)
    if (rtl) await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), animations: 'disabled' })
  })
}
