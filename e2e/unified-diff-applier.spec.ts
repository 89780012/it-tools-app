import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'unified-diff-applier'
const route = `/tools/${id}`
const patched = 'port=8080\nworkers=4\nmode=production\nlog_level=info\n'
type Messages = typeof import('../src/i18n/messages/unified-diff-applier-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { tools, unifiedDiffApplier: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const textbox = (name: string) => tool.getByRole('textbox', { name, exact: true })
  return {
    t, w, tool, button, guide: tools[id],
    source: textbox(t.source), patch: textbox(t.patch), output: textbox(t.output),
    apply: button(t.apply), error: tool.getByRole('alert'), status: tool.getByRole('status').first(),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('applies, copies, downloads and clears a patch; an empty result remains exportable', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.source).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(f.patch).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(f.apply).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.status).toHaveText(f.t.applied)
  await expect(f.output).toHaveValue(patched)
  for (const [metric, value] of Object.entries({ hunks: '1', added: '2', removed: '1' })) {
    await expect(f.tool.getByTestId(`diff-${metric}`)).toHaveText(value)
  }

  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(patched)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('patched.txt')
  expect(readFileSync(await download.path(), 'utf8')).toBe(patched)

  await f.source.fill('old\n')
  await expect(f.output).toHaveCount(0)
  await f.patch.fill('--- old.txt\n+++ new.txt\n@@ -1 +0,0 @@\n-old\n')
  await f.apply.click()
  await expect(f.status).toHaveText(f.t.applied)
  await expect(f.output).toHaveValue('')
  const [emptyDownload] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(readFileSync(await emptyDownload.path())).toHaveLength(0)
  await f.button(f.w.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.patch).toHaveValue('')
  await expect(f.output).toHaveCount(0)
  await expect(f.status).toHaveText(f.t.waiting)
})

test('finds the tool by localized search, full category, keyboard search and saved views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('\u6587\u672c\u6253\u8865\u4e01')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developer = visibleToolsConfig.find(group => group.id === 'developer')!
  const index = developer.tools.findIndex(tool => tool.id === id)
  for (let offset = 36; offset <= index; offset += 36) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('apply git patch')
  const match = dialog.locator(`a[href="${route}"]`)
  await expect(match).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(form(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/text-diff"]')).toBeVisible()

  await page.getByTestId('tool-page-favorite').press('Enter')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '\u4e2d\u6587', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
})

test('renders a working form, localized errors and expandable FAQ in all 12 languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = form(page, locale)
    const number = new Intl.NumberFormat(locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()

    await f.apply.click()
    await expect(f.error).toHaveText(f.t.errors.empty)
    await expect(f.patch).toBeFocused()
    await expect(f.patch).toHaveAttribute('aria-invalid', 'true')
    await expect(f.patch).toHaveAttribute('aria-describedby', `${id}-patch-hint ${id}-error`)
    await f.button(f.w.example).click()
    expect(await f.patch.evaluate(field => field.scrollHeight <= field.clientHeight), `Example fits in ${locale}`).toBe(true)
    const source = await f.source.inputValue()
    await f.source.fill(source.replace('workers=2', 'workers=2 '))
    await f.apply.click()
    await expect(f.error).toHaveText(
      f.t.errors.mismatch.replace('{line}', number.format(5)).replace('{sourceLine}', number.format(2)),
    )
    await expect(f.output).toHaveCount(0)
    await f.source.fill(source)
    await f.apply.click()
    await expect(f.error).toHaveCount(0)
    await expect(f.output).toHaveValue(patched)
    for (const field of [f.source, f.patch, f.output]) await expect(field).toHaveCSS('direction', 'ltr')
    await expect(f.tool.getByTestId('diff-added')).toHaveText(number.format(2))
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/unifiedDiffApplier\.|tools\.unified-diff-applier\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      const cat = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      for (const control of [f.source, f.patch, f.apply, f.output, f.button(f.w.copy), f.button(f.w.download)]) {
        const box = (await control.boundingBox())!
        expect(box.x + box.width).toBeLessThanOrEqual(cat.x)
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('keeps input and result controls usable on mobile and desktop in both themes', async ({ page }, info) => {
  await page.goto(route)
  const f = form(page)
  await f.button(f.w.example).click()
  await f.apply.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.output).toHaveValue(patched)
      const source = (await f.source.boundingBox())!
      const patch = (await f.patch.boundingBox())!
      if (width === 390) expect(patch.y).toBeGreaterThan(source.y + source.height)
      else expect(patch.x).toBeGreaterThan(source.x + source.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
