import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'srt-to-webvtt'
const route = `/tools/${id}`
const exampleInput = '1\n00:00:01,250 --> 00:00:03,750\nResearch & development\n\n2\n00:00:04,000 --> 00:00:06,500\nFirst line\nSecond line'
const exampleVtt = 'WEBVTT\n\n00:00:01.250 --> 00:00:03.750\nResearch &amp; development\n\n00:00:04.000 --> 00:00:06.500\nFirst line\nSecond line\n'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.srtToWebVtt, content: messages.tools[id], shared }
}

async function checkPageWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

async function closeNoticeboard(page: Page) {
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

test('keyboard discovery, file import, native WebVTT parsing, exports and saved tools', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  const chunks: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) chunks.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.goto('/')
  await closeNoticeboard(page)
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(chunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await expect(search.locator('a[href^="/tools/"]')).toHaveCount(15)
  await search.getByRole('textbox').fill('captions for web video')
  await search.locator(`a[href="${route}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${route}$`))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await expect(sidebar.getByTestId('sidebar-browse-text')).toBeVisible()
  expect(chunks).toHaveLength(1)

  const tool = page.locator(`[data-tool="${id}"]`)
  const source = tool.getByRole('textbox', { name: text.source, exact: true })
  const convert = tool.getByRole('button', { name: text.convert, exact: true })
  const fileButton = tool.getByRole('button', { name: text.file, exact: true })
  const output = tool.getByRole('textbox', { name: text.output, exact: true })
  const fileInput = tool.getByTestId('srt-file')

  const chooser = page.waitForEvent('filechooser')
  await fileButton.press('Enter')
  await (await chooser).setFiles({
    name: 'clip.srt',
    mimeType: 'application/x-subrip',
    buffer: Buffer.from('\ufeff' + exampleInput.replaceAll('\n', '\r\n')),
  })
  await expect(source).toHaveValue('\ufeff' + exampleInput)
  await expect(source).toBeFocused()
  await source.press('Tab')
  await expect(convert).toBeFocused()
  await convert.press('Enter')
  await expect(output).toHaveValue(exampleVtt)
  await expect(tool.getByText('Cues converted: 2', { exact: true })).toBeVisible()
  const sourceBox = (await source.boundingBox())!
  expect((await output.boundingBox())!.x).toBeGreaterThan(sourceBox.x + sourceBox.width)

  const download = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const saved = await download
  expect(saved.suggestedFilename()).toBe('subtitles.vtt')
  const vtt = readFileSync((await saved.path())!, 'utf8')
  expect(vtt).toBe(exampleVtt)
  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(vtt)

  const nativeCues = await page.evaluate(async text => {
    const video = document.createElement('video')
    const track = document.createElement('track')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/vtt' }))
    try {
      const loaded = new Promise<void>((resolve, reject) => {
        track.addEventListener('load', () => resolve(), { once: true })
        track.addEventListener('error', () => reject(new Error('Chromium could not read the VTT track')), { once: true })
      })
      video.append(track)
      document.body.append(video)
      track.src = url
      track.track.mode = 'hidden'
      await loaded
      return Array.from(track.track.cues ?? [], cue => ({
        start: cue.startTime,
        end: cue.endTime,
        text: (cue as VTTCue).getCueAsHTML().textContent,
      }))
    } finally {
      video.remove()
      URL.revokeObjectURL(url)
    }
  }, vtt)
  expect(nativeCues).toEqual([
    { start: 1.25, end: 3.75, text: 'Research & development' },
    { start: 4, end: 6.5, text: 'First line\nSecond line' },
  ])

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkPageWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  await fileInput.setInputFiles({ name: 'legacy.srt', mimeType: 'application/x-subrip', buffer: Buffer.from([0xff]) })
  await expect(tool.getByRole('alert')).toHaveText(text.errors.fileEncoding)
  await expect(fileButton).toHaveAccessibleDescription(text.errors.fileEncoding)
  await expect(output).toHaveCount(0)
  await fileInput.setInputFiles({ name: 'large.srt', mimeType: 'application/x-subrip', buffer: Buffer.alloc(600_001) })
  await expect(tool.getByRole('alert')).toHaveText(text.errors.fileSize)
  await fileInput.setInputFiles({ name: 'clip.srt', mimeType: 'application/x-subrip', buffer: Buffer.from(exampleInput) })
  await expect(source).toHaveValue(exampleInput)
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await convert.press('Enter')
  await expect(output).toHaveValue(exampleVtt)
  await tool.getByRole('button', { name: shared.clear, exact: true }).press('Enter')
  await expect(source).toHaveValue('')
  await expect(source).toBeFocused()
  await expect(output).toHaveCount(0)
  await convert.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.empty)

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await expect(page.getByTestId('new-arrivals')).toHaveAttribute('data-phase', 'resting')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale}: localized search, conversion, timing error and keyboard FAQ`, async ({ page }, info) => {
    const { text, content, shared } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const ar = locale === 'ar'
    await page.setViewportSize({ width: ar ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: ar ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    const card = page.getByTestId(`tool-card-${id}`)
    const link = card.locator(`a[href="${prefix}${route}"]`)
    await expect(link).toContainText(content.name)
    await link.press('Enter')
    const tool = page.locator(`[data-tool="${id}"]`)
    await expect(page).toHaveURL(new RegExp(`${prefix}${route}$`))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', ar ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(ar ? /\bdark\b/ : /\blight\b/)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await expect(tool.getByRole('button', { name: text.file, exact: true })).toBeEnabled()
    const source = tool.getByRole('textbox', { name: text.source, exact: true })
    const output = tool.getByRole('textbox', { name: text.output, exact: true })
    const convert = tool.getByRole('button', { name: text.convert, exact: true })
    await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
    await expect(source).toHaveValue(exampleInput)
    await convert.press('Enter')
    await expect(output).toHaveValue(exampleVtt)
    await expect(tool.getByText(text.summary.replace('{count}', new Intl.NumberFormat(locale).format(2)), { exact: true })).toBeVisible()
    await expect(source).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveAttribute('dir', 'ltr')
    expect((await output.boundingBox())!.y).toBeGreaterThan((await source.boundingBox())!.y)
    await checkPageWidth(page)
    if (ar || locale === 'zh') {
      await closeNoticeboard(page)
      await page.evaluate(() => scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-success.png`), fullPage: true, animations: 'disabled' })
    }

    await source.fill('6\n00:00:02,000 --> 00:00:02,000\nzero duration')
    await expect(output).toHaveCount(0)
    await convert.press('Enter')
    const error = text.errors.order.replace('{cue}', new Intl.NumberFormat(locale).format(1))
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(source).toBeFocused()
    await expect(source).toHaveAccessibleDescription(`${text.hint} ${error}`)
    expect(await page.getByRole('main').innerText()).not.toMatch(/srtToWebVtt\.|tools\.srt-to-webvtt\.|workbench\.|seo\./)
    if (ar) {
      await page.evaluate(() => scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), animations: 'disabled', fullPage: true })
    }

    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
  })
}
