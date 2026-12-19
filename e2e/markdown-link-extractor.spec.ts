import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'markdown-link-extractor'
const route = `/tools/${id}`
type ToolMessages = typeof import('../src/i18n/messages/markdown-link-extractor-additions/en.json')
type CoreMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function labels(locale: Locale) {
  const { tools, markdownLinks } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as ToolMessages
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as CoreMessages
  return { guide: tools[id], t: markdownLinks, workbench }
}

function controls(page: Page, locale: Locale) {
  const { t, workbench } = labels(locale)
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool,
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    extract: tool.getByRole('button', { name: t.extract, exact: true }),
    example: tool.getByRole('button', { name: workbench.example, exact: true }),
    clear: tool.getByRole('button', { name: workbench.clear, exact: true }),
    entries: tool.getByRole('list', { name: t.entries, exact: true }),
    output: tool.getByRole('textbox', { name: t.report, exact: true }),
  }
}

async function checkFaq(page: Page, locale: Locale) {
  const { guide } = labels(locale)
  const question = page.getByRole('button', { name: guide.faq[0].question, exact: true })
  const answer = page.getByText(guide.faq[0].answer, { exact: true })
  await expect(question).toHaveAttribute('aria-expanded', 'false')
  await expect(answer).toBeHidden()
  await question.press('Enter')
  await expect(question).toHaveAttribute('aria-expanded', 'true')
  await expect(answer).toBeVisible()
  await answer.evaluate(async element => {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await Promise.all(element.parentElement!.getAnimations().map(animation => animation.finished))
  })
  await expect.poll(() => answer.evaluate(element => {
    const answerBounds = element.getBoundingClientRect()
    const panelBounds = element.parentElement!.getBoundingClientRect()
    return answerBounds.top >= panelBounds.top && answerBounds.bottom <= panelBounds.bottom + 1
  })).toBe(true)
}

test('desktop category, keyboard search, extraction, exports, theme and saved views', async ({ page }, info) => {
  const { guide, t, workbench } = labels('en')
  const errors: string[] = []
  const externalRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (new URL(request.url()).hostname === 'example.com') externalRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-frontend')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/color-converter')
  await sidebar.getByTestId('sidebar-browse-frontend').click()
  await expect(page.getByTestId('category-frontend')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  await search.fill('文档链接清单')
  const link = dialog.getByRole('link', { name: guide.name })
  await expect(link).toHaveAttribute('href', route)
  await search.press('ArrowDown')
  await expect(link).toBeFocused()
  await link.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  const { tool, source, extract, example, clear, entries, output } = controls(page, 'en')
  await expect(extract).toBeInViewport({ ratio: 1 })
  await extract.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
  await expect(source).toBeFocused()
  await example.click()
  await expect(source).toBeFocused()
  await source.press('Tab')
  await expect(extract).toBeFocused()
  await extract.press('Enter')
  await expect(entries.getByRole('listitem')).toHaveCount(5)
  await expect(entries.getByRole('link')).toHaveCount(0)
  await expect(entries.getByRole('img')).toHaveCount(0)
  await expect(entries.getByText('https://example.com/releases', { exact: true })).toHaveCount(1)
  const json = await output.inputValue()
  expect(JSON.parse(json)).toMatchObject({ links: 4, images: 1, entries: expect.arrayContaining([
    { kind: 'image', label: 'Status badge', destination: './status.svg', title: 'Build status' },
    { kind: 'link', label: 'API reference', destination: 'https://example.com/api', title: 'API docs' },
  ]) })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('markdown-links.json')
  const downloaded = await download.path()
  expect(readFileSync(downloaded, 'utf8')).toBe(json)
  expect(externalRequests).toEqual([])

  await checkFaq(page, 'en')
  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('desktop-light.png'), fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(json)
  await page.screenshot({ path: info.outputPath('desktop-dark.png'), fullPage: true, animations: 'disabled' })

  await clear.click()
  await expect(source).toBeFocused()
  await expect(source).toHaveValue('')
  await expect(output).toHaveCount(0)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  expect(errors).toEqual([])
})

test('large result keeps a paginated preview and full export, and over-limit input clears stale results', async ({ page }) => {
  await page.goto(route)
  const { t, workbench } = labels('en')
  const { tool, source, extract, entries, output } = controls(page, 'en')
  const longDestination = `/assets/${'a'.repeat(850)}`
  const list = Array.from({ length: 500 }, (_, i) => `[Item ${i + 1}][shared]`).join('\n')
  await source.fill(`${list}\n\n[shared]: ${longDestination}`)
  await extract.click()
  await expect(entries.getByRole('listitem')).toHaveCount(8)
  await expect(entries.getByText('Item 1', { exact: true })).toBeVisible()
  await expect(entries.getByText(longDestination, { exact: true })).toHaveCount(0)
  const next = tool.getByRole('button', { name: 'Next', exact: true })
  await next.press('Enter')
  await expect(entries.getByText('Item 9', { exact: true })).toBeVisible()
  await expect(output).toHaveCount(0)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('group', { name: t.report }).getByRole('button', { name: workbench.download }).click(),
  ])
  const exported = JSON.parse(readFileSync(await download.path(), 'utf8'))
  expect(exported.entries).toHaveLength(500)
  expect(exported.entries[499]).toMatchObject({ label: 'Item 500', destination: longDestination })

  await source.fill(`${list}\n[Extra][shared]\n\n[shared]: ${longDestination}`)
  await extract.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.reportLimit.replace('{entries}', '500').replace('{reportChars}', '500,000'))
  await expect(entries).toHaveCount(0)
  await expect(tool.getByRole('button', { name: workbench.download, exact: true })).toHaveCount(0)
  await source.fill('x'.repeat(100_001))
  await extract.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.inputLimit.replace('{chars}', '100,000'))
  await expect(source).toBeFocused()

  await source.fill('See `[example](./in-code)` and [unresolved][reference].')
  await extract.click()
  await expect(tool.getByRole('alert')).toHaveCount(0)
  expect(JSON.parse(await output.inputValue())).toEqual({ links: 0, images: 0, entries: [] })
})

test.describe('localized search and extraction on mobile', () => {
  test.use({ isMobile: true, hasTouch: true })

  for (const locale of locales) {
    test(`${locale} search, result, error and FAQ`, async ({ page }, info) => {
      const { guide, t, workbench } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const width = ['ar', 'de', 'hi'].includes(locale) ? 320 : 390
      const theme = locale === 'ar' ? 'dark' : 'light'
      const scripts: string[] = []
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const asset = new URL(request.url()).pathname
        if (/^\/assets\/.*\.js$/.test(asset)) scripts.push(asset)
      })
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme: theme })
      await page.goto(prefix || '/')
      const search = page.getByTestId('tool-search')
      await expect(search).toBeInViewport()
      await search.fill(guide.name)
      const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name, exact: true })
      await expect(link).toHaveAttribute('href', `${prefix}${route}`)
      expect(scripts.filter(asset => asset.startsWith('/assets/messages-'))).toEqual([expect.stringMatching(`/messages-${locale}-`)])
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(false)
      await link.click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(theme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${route}`)
      const { tool, source, extract, example, entries, output } = controls(page, locale)
      await extract.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
      await expect(source).toBeFocused()
      await expect(source).toHaveAttribute('aria-invalid', 'true')
      await expect(source).toBeInViewport()
      if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png') })
      await example.click()
      await extract.click()
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(true)
      await expect(entries.getByRole('listitem')).toHaveCount(5)
      await expect(entries.getByText(t.image, { exact: true })).toBeVisible()
      await expect(tool.getByRole('button', { name: workbench.copy, exact: true })).toBeEnabled()
      for (const element of [source, output, entries.locator('code').first()]) await expect(element).toHaveAttribute('dir', 'ltr')
      expect(JSON.parse(await output.inputValue())).toMatchObject({ links: 4, images: 1 })
      await checkFaq(page, locale)
      expect(await page.locator('body').innerText()).not.toMatch(/(?:markdownLinks|tools\.markdown-link-extractor)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
      expect(errors).toEqual([])
    })
  }
})
