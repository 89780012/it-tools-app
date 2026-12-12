import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'wav-audio-trimmer'
const route = `/tools/${id}`

function messages(locale: Locale) {
  const read = (group: string) => JSON.parse(readFileSync(new URL(
    `../src/i18n/messages/${group}-additions/${locale}.json`, import.meta.url,
  ), 'utf8'))
  const dictionary = read(id)
  return { text: dictionary.wavTrimmer, content: dictionary.tools[id], shared: read('core').workbench }
}

function recording(samples: Buffer) {
  // 8 kHz, two channels, signed 16-bit PCM with an odd-sized JUNK chunk.
  const header = Buffer.from('524946460000000057415645666d74201000000001000200401f0000007d0000040010004a554e4b01000000ff006461746100000000', 'hex')
  header.writeUInt32LE(header.length + samples.length - 8, 4)
  header.writeUInt32LE(samples.length, header.length - 4)
  return { name: 'recording.wav', mimeType: 'audio/wav', buffer: Buffer.concat([header, samples]) }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

test('finds the tool with the keyboard, then trims, plays, and downloads exact stereo frames', async ({ page }, info) => {
  const { text, content, shared } = messages('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const media = sidebar.getByTestId('sidebar-category-image')
  await media.press('Enter')
  const earlyLinks = media.locator('..').locator('a[href^="/tools/"]')
  await expect(earlyLinks).toHaveCount(8)
  await expect(earlyLinks.first()).toHaveAttribute('href', '/tools/qr-code-generator')
  await sidebar.getByTestId('sidebar-browse-image').press('Enter')
  await expect(page.getByTestId('category-image')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('wav audio cutter')
  const match = dialog.getByRole('link', { name: new RegExp(content.name) })
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === route)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const choose = button(text.choose)
  const start = tool.getByRole('textbox', { name: text.start })
  const end = tool.getByRole('textbox', { name: text.end })
  const alert = tool.getByRole('alert')
  const downloadButton = button(text.download)
  const upload = tool.locator('input[type="file"]')
  await button(text.trim).press('Enter')
  await expect(alert).toHaveText(text.errors.missing)
  await expect(choose).toBeFocused()

  const samples = Buffer.alloc(32000)
  for (let index = 0; index < samples.length; index++) samples[index] = index % 251
  const pendingChooser = page.waitForEvent('filechooser')
  await choose.press('Enter')
  await (await pendingChooser).setFiles(recording(samples))
  const original = tool.locator('audio').filter({ visible: true }).first()
  await expect(original).toHaveAttribute('aria-label', text.sourcePreview)
  await expect.poll(() => original.evaluate((audio: HTMLAudioElement) => audio.duration)).toBe(1)
  await start.fill('0.25')
  await end.fill('0.75')
  await end.press('Enter')
  await expect(tool.getByRole('status')).toHaveText('0.5 sec · Sample frames: 4,000')
  const player = tool.locator('audio').last()
  await expect(player).toHaveAttribute('aria-label', text.clipPreview)
  await expect.poll(() => player.evaluate((audio: HTMLAudioElement) => audio.duration)).toBe(0.5)
  await player.evaluate(async (audio: HTMLAudioElement) => {
    audio.muted = true
    await audio.play()
  })
  await expect.poll(() => player.evaluate((audio: HTMLAudioElement) => audio.currentTime)).toBeGreaterThan(0)
  await player.evaluate((audio: HTMLAudioElement) => {
    audio.pause()
    audio.currentTime = 0
    audio.muted = false
  })

  const pendingDownload = page.waitForEvent('download')
  await downloadButton.press('Enter')
  const download = await pendingDownload
  expect(download.suggestedFilename()).toBe('trimmed.wav')
  const bytes = readFileSync((await download.path())!)
  expect(bytes.subarray(0, 44).toString('hex')).toBe(
    '52494646a43e000057415645666d74201000000001000200401f0000007d00000400100064617461803e0000',
  )
  expect(bytes.subarray(44).equals(samples.subarray(8000, 24000))).toBe(true)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  await end.fill('1.25')
  await expect(downloadButton).toHaveCount(0)
  await button(text.trim).press('Enter')
  await expect(alert).toHaveText(text.errors.bounds)
  await expect(end).toBeFocused()
  await expect(end).toHaveAttribute('aria-invalid', 'true')
  await end.fill('')
  await button(text.trim).press('Enter')
  await expect.poll(() => player.evaluate((audio: HTMLAudioElement) => audio.duration)).toBe(0.75)
  await upload.setInputFiles(recording(Buffer.alloc(0)))
  await expect(alert).toHaveText(text.errors.emptyFile)
  await expect(downloadButton).toHaveCount(0)
  await upload.setInputFiles({ ...recording(samples), buffer: Buffer.from('invalid') })
  await expect(alert).toHaveText('The file does not have a RIFF/WAVE header.')
  await expect(choose).toHaveAttribute('aria-invalid', 'true')
  await button(shared.clear).press('Enter')
  await expect(choose).toBeFocused()
  await expect(start).toHaveValue('0')
  await expect(end).toBeEmpty()
  await expect(alert).toHaveCount(0)
  await expect(tool.locator('audio')).toHaveCount(0)

  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await page.reload()
    await expect(page.getByTestId(`view-${view}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(card.getByRole('link')).toHaveAttribute('href', '/zh' + route)
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile search, trimming, localized validation and FAQ`, async ({ page }, info) => {
    const { text, shared, content } = messages(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(content.name)
    const link = page.getByTestId(`tool-card-${id}`).getByRole('link')
    await expect(link).toHaveAttribute('href', prefix + route)
    await expect(link).toHaveText(content.name)
    await link.click()
    await expect(page).toHaveURL(url => url.pathname === prefix + route)
    await expect(page.locator('main h1')).toHaveText(content.name)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', new RegExp(`^${locale}_`))
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og-image\.png$/)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /\/og-image\.png$/)

    const tool = page.locator(`[data-tool="${id}"]`)
    const button = (name: string) => tool.getByRole('button', { name, exact: true })
    const start = tool.getByRole('textbox', { name: text.start })
    const end = tool.getByRole('textbox', { name: text.end })
    await button(shared.example).click()
    await expect(start).toHaveValue('0.25')
    await expect(end).toHaveValue('0.75')
    await expect(start).toHaveAttribute('dir', 'ltr')
    if (rtl) {
      await start.fill('٠٫٢٥')
      await end.fill('٠٫٧٥')
    }
    await button(text.trim).click()
    await expect(button(text.download)).toBeVisible()
    await expect.poll(() => tool.locator('audio').last().evaluate((audio: HTMLAudioElement) => audio.duration)).toBe(0.5)
    await expect(tool).not.toContainText(/wavTrimmer\.|workbench\.|wavInspector\./)

    const faq = content.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-trim.png`), fullPage: true, animations: 'disabled' })

    await end.fill('0.1')
    await button(text.trim).click()
    await expect(tool.getByRole('alert')).toHaveText(text.errors.order)
    await expect(end).toBeFocused()
    await expect(end).toHaveAttribute('aria-invalid', 'true')
    await expect(button(text.download)).toHaveCount(0)
    await checkWidth(page)
    if (rtl) {
      await expect(tool.getByRole('alert')).toBeInViewport({ ratio: 1 })
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), animations: 'disabled' })
    }
  })
}
