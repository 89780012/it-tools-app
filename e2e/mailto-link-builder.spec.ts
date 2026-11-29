import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'mailto-link-builder', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/mailto-additions/${locale}.json`, 'utf8'))

test('mail links, validation, keyboard, copy/download, search and saved discovery', async ({ page }, info) => {
  const t = messages('en').mailtoBuilder, errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-frontend').click()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-frontend').click()
  await expect(page).toHaveURL(/category=frontend/)
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(visibleToolsConfig.find(group => group.id === 'frontend')!.tools.length)
  await expect(page.getByTestId('tool-card-color-contrast-checker')).toBeVisible()
  await page.getByTestId('tool-search').fill('mailto bcc')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), to = tool.locator('#mailto-to')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  const uri = tool.getByTestId('mailto-uri'), html = tool.getByTestId('mailto-html')
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
  await expect(to).toBeFocused()
  await expect(to).toHaveAttribute('aria-invalid', 'true')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(to).toBeFocused()
  await page.keyboard.press('Enter')
  const url = await uri.getByRole('textbox').inputValue()
  expect(url).toContain('mailto:hello%2Bweb@example.com,team@example.org?cc=review%40example.com')
  expect(new URL(url).searchParams.get('subject')).toBe(t.exampleSubject)
  expect(new URL(url).searchParams.get('body')).toBe(t.exampleBody.replace(/\n/g, '\r\n'))
  const code = await html.getByRole('textbox').inputValue()
  expect(code).toContain('&amp;subject=')
  for (const [panel, value, filename] of [[uri, url, 'mailto-link.txt'], [html, code, 'mailto-link.html']] as const) {
    await panel.getByRole('button', { name: 'Copy', exact: true }).click()
    await expect(panel.getByRole('status')).toHaveText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await panel.getByRole('button', { name: 'Download', exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-results.png'), fullPage: true })
  await to.fill('a?x=1&tag@example.com')
  await expect(uri).toHaveCount(0)
  await run.click()
  const safeUrl = new URL(await uri.getByRole('textbox').inputValue())
  expect(decodeURIComponent(safeUrl.pathname)).toBe('a?x=1&tag@example.com')
  expect(safeUrl.searchParams.get('tag')).toBeNull()
  for (const [field, value, code] of [
    ['to', 'Name <a@example.com>', 'address'], ['cc', 'a@example.com,', 'address'],
    ['bcc', 'bad', 'address'], ['subject', 'x'.repeat(1001), 'limit'],
    ['body', 'hello\x01', 'control'], ['to', Array(101).fill('a@b').join(','), 'count'],
  ]) {
    for (const key of ['to', 'cc', 'bcc', 'subject', 'body']) await tool.locator(`#mailto-${key}`).fill(key === 'to' ? 'a@example.com' : '')
    const fieldInput = tool.locator(`#mailto-${field}`)
    await fieldInput.fill(value)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{limit}', '1000'))
    await expect(fieldInput).toBeFocused()
    await expect(fieldInput).toHaveAttribute('aria-invalid', 'true')
    await expect(uri).toHaveCount(0)
  }
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  for (const key of ['to', 'cc', 'bcc', 'subject', 'body']) await expect(tool.locator(`#mailto-${key}`)).toHaveValue('')
  await expect(to).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await page.goto('/')
  await page.reload()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('mailto')
  await dialog.locator(`a[href="${path}"]`).focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(errors).toEqual([])
})

test('12 languages: mobile search, success, localized errors, help and full SEO', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.mailtoBuilder, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href', `https://www.toolkitpub.com${language === 'en' ? '' : '/' + language}${path}`)
    for (const [selector, content] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', content)
    const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    for (const key of ['to', 'cc', 'bcc', 'subject', 'body']) await expect(tool.locator(`#mailto-${key}`)).toHaveAccessibleName(t[key])
    await expect(tool.locator('#mailto-to')).toHaveAttribute('dir', 'ltr')
    await expect(tool.locator('#mailto-body')).toHaveAttribute('dir', 'auto')
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
    await tool.locator('#mailto-to').fill('Alice+web@EXAMPLE.COM')
    await tool.locator('#mailto-bcc').fill('private@example.org')
    await tool.locator('#mailto-subject').fill(t.exampleSubject)
    await tool.locator('#mailto-body').fill(t.exampleBody)
    await run.click()
    const url = await tool.getByTestId('mailto-uri').getByRole('textbox').inputValue()
    expect(url).toContain('mailto:Alice%2Bweb@example.com?bcc=private%40example.org')
    expect(new URL(url).searchParams.get('subject')).toBe(t.exampleSubject)
    expect(new URL(url).searchParams.get('body')).toBe(t.exampleBody.replace(/\n/g, '\r\n'))
    expect(await tool.getByTestId('mailto-html').getByRole('textbox').inputValue()).toContain(`>${t.linkText}</a>`)
    await expect(tool.getByTestId('mailto-summary')).toHaveText(t.summary.replace('{count}', '2').replace('{bytes}', String(url.length)))
    await tool.locator('summary').focus()
    await page.keyboard.press('Enter')
    for (const key of ['formatHelp', 'encodingHelp', 'privacyHelp']) await expect(tool.locator('details').getByText(t[key], { exact: true })).toBeVisible()
    expect(await tool.innerText()).not.toMatch(/mailtoBuilder\.|tools\.mailto-link-builder/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-results.png`), fullPage: true })
    await tool.locator('#mailto-bcc').fill('invalid')
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.address)
    await expect(tool.locator('#mailto-bcc')).toBeFocused()
    await expect(tool.getByTestId('mailto-uri')).toHaveCount(0)
    if (locale === 'zh') await page.screenshot({ path: info.outputPath('zh-mobile-error.png'), fullPage: true })
    await tool.locator('#mailto-bcc').fill('')
    await tool.locator('#mailto-subject').fill('x'.repeat(1001))
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.limit.replace('{limit}', '1000'))
    await expect(tool.locator('#mailto-subject')).toBeFocused()
  }
  expect(errors).toEqual([])
})

test('desktop/mobile, light/dark, RTL and long multilingual messages', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const t = messages(locale).mailtoBuilder, tool = page.locator(`[data-tool="${id}"]`)
    await tool.locator('#mailto-to').fill('a@example.com')
    await tool.locator('#mailto-subject').fill('موضوع & 计划 + 😀')
    await tool.locator('#mailto-body').fill('ملاحظة 中文 😀\n'.repeat(1000))
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('mailto-uri')).toBeVisible()
    await expect(tool.getByTestId('mailto-html')).toBeVisible()
    expect(await tool.getByTestId('mailto-uri').getByRole('textbox').inputValue()).toContain('%F0%9F%98%80%0D%0A')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-long-message.png`), fullPage: true })
  }
})
