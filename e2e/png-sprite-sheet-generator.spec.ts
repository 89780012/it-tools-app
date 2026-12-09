import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'png-sprite-sheet-generator'
const path = '/tools/' + id
const origin = 'https://www.toolkitpub.com'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync('src/i18n/messages/' + id + '-additions/' + locale + '.json', 'utf8'))
  const { workbench } = JSON.parse(readFileSync('src/i18n/messages/core-additions/' + locale + '.json', 'utf8'))
  return { labels: messages.pngSpriteSheet, content: messages.tools[id], workbench }
}

function pngFile(name: string, base64: string) {
  return { name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
}

const red = pngFile('red.png', 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4z8AARAwMAAz8Af9c/RSVAAAAAElFTkSuQmCC')
const blue = pngFile('blue.png', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAACCAYAAACZgbYnAAAAEElEQVR4nGNgYPj/nwFEAAAP+gP9jN1qlAAAAABJRU5ErkJggg==')
const animated = pngFile('animated.png', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACGFjVEwAAAACAAAAAPONk3AAAAAaZmNUTAAAAAAAAAABAAAAAQAAAAAAAAAAAAEAAQAAVirfMQAAAA1JREFUeJxjYPjP8B8ABAEB/3HrR+UAAAAaZmNUTAAAAAEAAAABAAAAAQAAAAAAAAAAAAEAAQAAzVk15QAAABFmZEFUAAAAAnicY2Bg+P8fAAMCAf/1e6XXAAAAAElFTkSuQmCC')

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

test('desktop category, global search, file order, PNG pixels, downloads and saved views', async ({ page }, info) => {
  const { labels, workbench, content } = messagesFor('en')
  const errors: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-image').press('Enter')
  await sidebar.getByTestId('sidebar-browse-image').press('Enter')
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId('tool-card-' + id)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('sprite sheet')
  await page.keyboard.press('ArrowDown')
  await expect(search.getByRole('link', { name: new RegExp(content.name) })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)

  const tool = page.locator('[data-tool="' + id + '"]')
  const build = tool.getByRole('button', { name: labels.build, exact: true })
  const choose = tool.getByRole('button', { name: labels.chooseFiles, exact: true })
  const upload = tool.locator('input[type=file]')
  const alert = tool.getByRole('alert')
  const output = tool.getByRole('textbox', { name: labels.manifest, exact: true })
  await build.press('Enter')
  await expect(alert).toHaveText(labels.errors.empty)
  await expect(choose).toBeFocused()
  await expect(choose).toHaveAttribute('aria-invalid', 'true')

  const pickerPromise = page.waitForEvent('filechooser')
  await choose.press('Enter')
  await (await pickerPromise).setFiles([red, blue, animated])
  const move = tool.getByRole('button', { name: /Move .*red\.png.* down/ })
  await move.press('Enter')
  await expect(move).toBeFocused()
  await expect(tool.getByRole('list', { name: labels.order }).getByRole('listitem').first()).toContainText(blue.name)
  await tool.getByRole('textbox', { name: labels.gap, exact: true }).fill('1')
  await build.press('Enter')
  await expect(output).toBeVisible()
  const report = await output.inputValue()
  expect(JSON.parse(report)).toEqual({
    image: 'sprite-sheet.png', width: 5, height: 5, columns: 2, rows: 2, cellWidth: 2, cellHeight: 2, gap: 1,
    sprites: [
      { name: blue.name, x: 0, y: 0, width: 1, height: 2 },
      { name: red.name, x: 3, y: 0, width: 2, height: 1 },
      { name: animated.name, x: 0, y: 3, width: 1, height: 1 },
    ],
  })
  const preview = tool.getByRole('img', { name: labels.preview, exact: true })
  await expect(preview).toBeVisible()
  expect(await preview.evaluate(image => image instanceof HTMLImageElement && image.decode().then(() => image.naturalWidth))).toBe(5)

  await tool.getByRole('button', { name: workbench.copy, exact: true }).press('Enter')
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  for (const [button, filename] of [[workbench.download, 'sprite-sheet.json'], [labels.downloadPng, 'sprite-sheet.png']]) {
    const promise = page.waitForEvent('download')
    await tool.getByRole('button', { name: button, exact: true }).press('Enter')
    const download = await promise
    expect(download.suggestedFilename()).toBe(filename)
    const bytes = readFileSync((await download.path())!)
    if (filename.endsWith('.json')) {
      expect(bytes.toString('utf8')).toBe(report)
      continue
    }
    const image = await page.evaluate(async base64 => {
      const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const context = canvas.getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      bitmap.close()
      return {
        width: canvas.width,
        height: canvas.height,
        pixels: [[0, 0], [0, 1], [1, 0], [2, 0], [3, 0], [4, 0], [0, 2], [0, 3], [3, 3]]
          .map(([x, y]) => Array.from(context.getImageData(x, y, 1, 1).data)),
      }
    }, bytes.toString('base64'))
    expect(image).toEqual({
      width: 5, height: 5,
      pixels: [
        [0, 0, 255, 255], [0, 0, 255, 255], [0, 0, 0, 0], [0, 0, 0, 0], [255, 0, 0, 255],
        [0, 0, 0, 0], [0, 0, 0, 0], [0, 255, 0, 255], [0, 0, 0, 0],
      ],
    })
  }

  await upload.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: red.buffer.subarray(0, 33) })
  await expect(output).toHaveCount(0)
  await build.press('Enter')
  await expect(alert).toHaveText(labels.errors.decode.replace('{filename}', '\u2068broken.png\u2069'))
  await expect(choose).toBeFocused()
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(preview).toBeVisible()
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp('\\b' + theme.toLowerCase() + '\\b'))
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath('desktop-' + theme.toLowerCase() + '.png'), animations: 'disabled' })
  }

  await tool.getByRole('button', { name: workbench.clear, exact: true }).press('Enter')
  await expect(choose).toBeFocused()
  await expect(tool.getByRole('list', { name: labels.order })).toHaveCount(0)
  await expect(output).toHaveCount(0)
  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId('view-' + view).click()
    await expect(card).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('view-' + view)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  expect(apiRequests).toEqual([])
  expect(errors).toEqual([])
})

for (const locale of locales) {
  test(locale + ' mobile discovery, example, validation and FAQ', async ({ page }, info) => {
    const { labels, workbench, content } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    const scheme = rtl ? 'dark' : 'light'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(content.name)
    const link = page.getByTestId('tool-card-' + id).getByRole('link', { name: content.name, exact: true })
    await expect(link).toHaveAttribute('href', prefix + path)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + path)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(new RegExp('\\b' + scheme + '\\b'))
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + prefix + path)
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(locales.length)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', origin + prefix + path)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', origin + '/og-image.png')
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', origin + '/og-image.png')

    const tool = page.locator('[data-tool="' + id + '"]')
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    const output = tool.getByRole('textbox', { name: labels.manifest, exact: true })
    await expect(output).toBeVisible()
    await expect(output).toHaveAttribute('dir', 'ltr')
    const number = new Intl.NumberFormat(locale)
    const summary = tool.getByRole('status').first()
    const dimensions = number.format(40) + ' × ' + number.format(30)
    await expect(summary).toHaveText(labels.summary.replace('{count}', number.format(3))
      .replace('{dimensions}', rtl ? '\u2066' + dimensions + '\u2069' : dimensions))
    if (rtl) {
      const positions = await summary.evaluate((element, values) => values.map(value => {
        const label = element.firstChild!
        const start = label.textContent!.indexOf(value)
        const range = document.createRange()
        range.setStart(label, start)
        range.setEnd(label, start + value.length)
        return range.getBoundingClientRect().left
      }), [number.format(40), number.format(30)])
      expect(positions[0]).toBeLessThan(positions[1])
    }
    expect(JSON.parse(await output.inputValue())).toMatchObject({
      sprites: [
        { name: 'heart.png', x: 0, y: 0, width: 16, height: 12 },
        { name: 'diamond.png', x: 22, y: 0, width: 14, height: 13 },
        { name: 'star.png', x: 0, y: 17, width: 18, height: 13 },
      ],
    })
    await checkWidth(page)
    if (locale === 'zh' || rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(locale + '-mobile-success.png'), fullPage: true, animations: 'disabled' })
    }

    const columns = tool.getByRole('textbox', { name: labels.columns, exact: true })
    await columns.fill('0')
    await expect(output).toHaveCount(0)
    await tool.getByRole('button', { name: labels.build, exact: true }).click()
    const validation = labels.errors.columns.replace('{columns}', number.format(32))
    await expect(columns).toBeFocused()
    await expect(columns).toHaveAttribute('aria-invalid', 'true')
    await expect(columns).toHaveAccessibleDescription(validation)
    await expect(tool.getByRole('alert')).toHaveText(validation)

    const faq = content.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    expect(await page.getByRole('main').innerText()).not.toMatch(/pngSpriteSheet\.|tools\.png-sprite-sheet-generator\.|workbench\.|seo\./)
    await checkWidth(page)
    if (rtl) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })
    }
  })
}
