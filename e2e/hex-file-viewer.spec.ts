import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'hex-file-viewer'
const route = `/tools/${id}`
const exampleHeader = '00000000  44 45 4d 4f 00 ff 0a 80  |DEMO....|'
type Messages = typeof import('../src/i18n/messages/hex-file-viewer-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, hexFileViewer: t } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Messages
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as { workbench: Record<string, string> }
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    tool, t, guide: tools[id], workbench, button,
    file: tool.locator('input[type=file]'),
    offset: tool.getByRole('textbox', { name: t.offset, exact: true }),
    dump: tool.getByRole('region', { name: t.dump, exact: true }),
    alert: tool.getByRole('alert'),
  }
}

test('opens a local file and exports the exact visible block', async ({ page }) => {
  const errors: string[] = []
  const dataRequests: string[] = []
  // Isolate the tool's requests from the analytics scripts in the shared HTML.
  await page.route(/^https:\/\/(www\.googletagmanager\.com|analytics\.ahrefs\.com)\//, route =>
    route.fulfill({ contentType: 'text/javascript', body: '' }),
  )
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (request.method() !== 'GET' || ['fetch', 'xhr'].includes(request.resourceType())) {
      dataRequests.push(request.url())
    }
  })
  await page.goto(route)
  const f = controls(page)
  await expect(f.offset).toBeDisabled()
  const file = Buffer.alloc(261, 0x78)
  Buffer.from([0x00, 0x20, 0x2e, 0x41, 0x7e, 0x7f, 0xc3, 0xa9]).copy(file)
  file.write('TAIL!', 256)
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), f.button(f.t.choose).press('Enter')])
  await picker.setFiles({ name: 'capture.bin', mimeType: 'application/octet-stream', buffer: file })
  await expect(f.tool.getByText('capture.bin', { exact: true })).toBeVisible()
  await expect(f.tool.getByText('File size: 261 bytes', { exact: true })).toBeVisible()
  await expect(f.tool.getByText('Showing byte offsets 0 through 127.', { exact: true })).toBeVisible()
  await expect(f.dump).toContainText('00000000  00 20 2e 41 7e 7f c3 a9  |. .A~...|')
  await expect(f.button(f.t.previous)).toBeDisabled()
  await f.button(f.t.next).press('Enter')
  await expect(f.offset).toHaveValue('128')
  await expect(f.dump).toContainText('00000080  78 78 78 78 78 78 78 78  |xxxxxxxx|')

  await f.offset.fill('0x100')
  await f.offset.press('Enter')
  await expect(f.offset).toBeFocused()
  await expect(f.tool.getByText('Showing byte offsets 256 through 260.', { exact: true })).toBeVisible()
  await expect(f.button(f.t.next)).toBeDisabled()
  const tail = `00000100  ${'54 41 49 4c 21'.padEnd(23)}  |TAIL!|\n`
  expect(await f.dump.textContent()).toBe(tail)
  await f.dump.focus()
  await page.keyboard.press('Tab')
  await expect(f.button(f.workbench.copy)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(tail)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('hex-100.txt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(tail)

  await f.offset.fill('261')
  await f.button(f.t.jump).click()
  await expect(f.alert).toHaveText(f.t.errors.bounds)
  await expect(f.offset).toBeFocused()
  await expect(f.offset).toHaveAttribute('aria-invalid', 'true')
  await expect(f.offset).toHaveAccessibleDescription(`${f.t.offsetHint} ${f.t.errors.bounds}`)
  expect(await f.dump.textContent()).toBe(tail)
  await f.button(f.t.previous).click()
  await expect(f.tool.getByText('Showing byte offsets 128 through 255.', { exact: true })).toBeVisible()
  await expect(f.alert).toHaveCount(0)
  await f.file.setInputFiles({ name: 'empty.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(0) })
  await expect(f.alert).toHaveText(f.t.errors.empty)
  await expect(f.dump).toHaveCount(0)
  await f.button(f.workbench.clear).press('Enter')
  await expect(f.button(f.t.choose)).toBeFocused()
  await expect(f.alert).toHaveCount(0)
  await expect(f.offset).toHaveValue('')
  expect(errors).toEqual([])
  expect(dataRequests).toEqual([])
})

test('reports a failed read and ignores a read completed after clearing', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await expect(f.button(f.t.choose)).toBeVisible()
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer
    Blob.prototype.arrayBuffer = function () {
      if (this.size === 1) return Promise.reject(new DOMException('Unreadable test file', 'NotReadableError'))
      if (this.size !== 2) return read.call(this)
      return new Promise<ArrayBuffer>(resolve => {
        window.addEventListener('finish-test-read', () => {
          resolve(new Uint8Array([0x4f, 0x4b]).buffer)
        }, { once: true })
      })
    }
  })
  await f.file.setInputFiles({ name: 'failed.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(1) })
  await expect(f.alert).toHaveText(f.t.errors.read)
  await f.file.setInputFiles({ name: 'pending.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(2) })
  await expect(f.tool.getByText(f.t.reading, { exact: true })).toBeVisible()
  await f.button(f.workbench.clear).click()
  await page.evaluate(async () => {
    window.dispatchEvent(new Event('finish-test-read'))
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  })
  await expect(f.dump).toHaveCount(0)
  await expect(f.tool.getByText(f.t.empty, { exact: true })).toBeVisible()
  await f.button(f.workbench.example).click()
  await expect(f.dump).toContainText(exampleHeader)
})

test('finds the viewer in the catalog, global search, favorites and recent tools', async ({ page }) => {
  await page.goto('/')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('hexdump')
  await expect(card.getByRole('link', { name: 'Hex File Viewer' })).toHaveAttribute('href', route)
  await page.getByTestId('tool-search').fill('')
  await page.getByTestId('category-developer').click()
  const category = visibleToolsConfig.find(group => group.id === 'developer')!
  const categoryPage = Math.floor(category.tools.findIndex(tool => tool.id === id) / 36) + 1
  for (let current = 1; current < categoryPage; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Hex File Viewer')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', route)
  await page.getByTestId('tool-page-favorite').click()
  await expect(page.getByTestId('tool-page-favorite')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('localizes the viewer, validation and FAQ in all 12 languages', async ({ page }, info) => {
  for (const locale of locales) {
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${prefix}${route}`)
    const f = controls(page, locale)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(f.button(f.t.choose)).toBeVisible()
    await f.button(f.workbench.example).click()
    await expect(f.dump).toContainText(exampleHeader)
    await expect(f.offset).toHaveAttribute('dir', 'ltr')
    await expect(f.dump).toHaveAttribute('dir', 'ltr')
    await f.offset.fill('xyz')
    await f.button(f.t.jump).click()
    await expect(f.alert).toHaveText(f.t.errors.offset)
    await f.offset.fill('272')
    await f.offset.press('Enter')
    await expect(f.dump).toContainText('00000110  45 4e 44')
    await expect(f.dump).toContainText('|END|')
    await expect(f.tool).not.toContainText(/hexFileViewer\.|tools\.hex-file-viewer\./)
    const faq = f.guide.faq[1]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    const answer = page.getByText(faq.answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await f.button(f.workbench.example).click()
      await expect(f.dump).toContainText(exampleHeader)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
      if (locale === 'ar') {
        await expect(f.tool.getByText(f.t.scrollHint, { exact: true })).toBeVisible()
        await f.dump.press('ArrowRight')
        await expect.poll(() => f.dump.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
      }
    }
  }
})

test('lays out the full workbench on desktop and mobile in both themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.workbench.example).click()
  await expect(f.dump).toContainText(exampleHeader)
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      expect(await f.dump.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
