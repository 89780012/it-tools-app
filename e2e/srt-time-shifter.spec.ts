import { test, expect, type Page, type Locator } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { SRT_EXAMPLE } from '../src/lib/srt-time-shifter'
const id = 'srt-time-shifter', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const expected = '1\n00:00:03,500 --> 00:00:06,000\nHello, world!\n\n2\n00:00:06,750 --> 00:00:08,500\nSecond subtitle.\nTwo lines.\n'
const cue = '1\n00:00:02,000 --> 00:00:04,500\nText'

// Chromium's insertText path (used by fill) takes >10s even in a bare textarea
// for thousands of lines. Test the actual clipboard paste workflow for SRT files.
async function pasteSubtitles(page: Page, input: Locator, text: string) {
  await page.evaluate(text => navigator.clipboard.writeText(text), text)
  await input.focus(); await input.press('Control+a'); await page.keyboard.press('Control+v')
  await expect(input).toHaveValue(text)
}

test('SRT shifts: discovery, keyboard, exact copy/download, failure recovery and saved tools', async ({ page }, info) => {
  const t = messages('en').srtTimeShifter, errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), source = tool.locator('#srt-source'), offset = tool.locator('#srt-offset')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(source).toHaveAccessibleName(t.source); await expect(offset).toHaveAccessibleName(t.offset)
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.empty)
  await expect(source).toBeFocused(); await expect(source).toHaveAttribute('aria-invalid', 'true')
  await expect(source).toHaveAttribute('aria-describedby', 'srt-source-hint srt-error')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(source).toBeFocused(); await expect(offset).toHaveValue('1500')
  await run.focus(); await page.keyboard.press('Enter')
  const output = tool.getByRole('textbox', { name: t.output, exact: true })
  await expect(output).toHaveValue(expected)
  await expect(tool.getByRole('status').first()).toHaveText(t.success.replace('{count}', '2'))
  await expect(tool.getByText('00:00:03,500', { exact: true })).toBeVisible()
  await expect(tool.getByText('00:00:08,500', { exact: true })).toBeVisible()
  await tool.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(tool.getByRole('status').last()).toHaveText('Copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('shifted-subtitles.srt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(expected)
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  await offset.fill('-2000'); await expect(output).toHaveCount(0)
  await offset.press('Enter')
  await expect(output).toHaveValue(SRT_EXAMPLE.replace('00:00:02,000', '00:00:00,000').replace('00:00:04,500', '00:00:02,500').replace('00:00:05,250', '00:00:03,250').replace('00:00:07,000', '00:00:05,000'))
  await offset.fill('-2001'); await offset.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(t.errors.bounds.replace('{cue}', '1'))
  await expect(source).toBeFocused(); await expect(output).toHaveCount(0)
  await offset.fill('1.5'); await offset.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(t.errors.offset)
  await expect(offset).toBeFocused(); await expect(offset).toHaveAttribute('aria-describedby', 'srt-offset-hint srt-error')
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  await offset.fill('0')
  const literal = '09\n00:00:00,000 --> 00:00:00,001\n<script>window.srtInjected=true</script>\n  你好 🌍 مرحبا  '
  await source.fill(literal); await run.click(); await expect(output).toHaveValue(literal + '\n')
  expect(await page.evaluate(() => 'srtInjected' in window)).toBe(false)
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(source).toBeFocused(); await expect(source).toHaveValue(''); await expect(offset).toHaveValue('0')
  await expect(tool.getByRole('alert')).toHaveCount(0); await expect(output).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Second subtitle.')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

test('12 languages: localized mobile search, success, all errors, help and full SEO', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.srtTimeShifter, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`, w = workbench(locale)
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), source = tool.locator('#srt-source'), offset = tool.locator('#srt-offset')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href', `https://www.toolkitpub.com${language === 'en' ? '' : '/' + language}${path}`)
    for (const [selector, value] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', value)
    await expect(source).toHaveAccessibleName(t.source); await expect(offset).toHaveAccessibleName(t.offset)
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    await expect(tool.getByRole('textbox', { name: t.output, exact: true })).toHaveValue(expected)
    await expect(tool.getByRole('status').first()).toHaveText(t.success.replace('{count}', '2'))
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['syntaxHelp', 'shiftHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    for (const [text, ms, code, index] of [
      ['', '0', 'empty', 0], ['x'.repeat(200001), '0', 'length', 0],
      [cue + '\u000b', '0', 'characters', 0], [Array(1001).fill(cue).join('\n\n'), '0', 'count', 0],
      ['invalid', '0', 'format', 1], [cue.replace('00:00:04,500', '00:00:01,000'), '0', 'order', 1],
      [cue, '-2001', 'bounds', 1], [cue, '1.5', 'offset', 0],
    ] as const) {
      if (text.length > 10_000) await pasteSubtitles(page, source, text)
      else await source.fill(text)
      await offset.fill(ms); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{cue}', String(index)))
      const invalid = code === 'offset' ? offset : source
      await expect(invalid).toBeFocused(); await expect(invalid).toHaveAttribute('aria-invalid', 'true')
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    expect(await tool.innerText()).not.toMatch(/srtTimeShifter\.|tools\.srt-time-shifter|undefined/)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(source).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('1000 cues stay bounded: mobile/desktop, RTL, light/dark and keyboard scrolling', async ({ page }, info) => {
  const long = Array.from({ length: 1000 }, (_, i) => `${i + 1}\n00:00:02,000 --> 00:00:04,500\n你好 🌍 مرحبا\n${'subtitle '.repeat(15)}`).join('\n\n')
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).srtTimeShifter
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`)
    await pasteSubtitles(page, tool.locator('#srt-source'), long)
    await tool.locator('#srt-offset').fill('1')
    await tool.locator('#srt-offset').press('Enter')
    await expect(tool.getByRole('status').first()).toHaveText(t.success.replace('{count}', '1000'))
    const output = tool.getByRole('textbox', { name: t.output, exact: true })
    expect(await output.inputValue()).toBe(long.replaceAll('00:00:02,000', '00:00:02,001').replaceAll('00:00:04,500', '00:00:04,501') + '\n')
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(320)
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-1000-cues.png`), fullPage: true })
  }
})
