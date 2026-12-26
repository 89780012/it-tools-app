import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'markdown-toc-generator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/markdown-toc-generator-additions/en.json')
type WorkbenchMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, markdownToc: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as WorkbenchMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, workbench, guide: tools[id],
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    first: tool.getByRole('combobox', { name: t.first, exact: true }),
    last: tool.getByRole('combobox', { name: t.last, exact: true }),
    output: tool.getByRole('textbox', { name: t.output, exact: true }),
    generate: tool.getByRole('button', { name: t.generate, exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('generates the requested levels with unique anchors and exports the same Markdown', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await expect(f.output).toHaveCount(0)
  const requests: string[] = []
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) requests.push(request.url())
  })

  await f.source.fill('# Install\n\n## Install\n\n#### Linux\n\n```md\n## Ignore\n```\n\n## API **reference**')
  await f.source.press('Tab')
  await expect(f.first).toBeFocused()
  await f.first.press('Tab')
  await expect(f.last).toBeFocused()
  await f.last.press('Tab')
  await expect(f.generate).toBeFocused()
  await page.keyboard.press('Enter')
  const expected = '- [Install](#install-1)\n  - [Linux](#linux)\n- [API reference](#api-reference)\n'
  await expect(f.output).toHaveValue(expected)
  await expect(f.tool.getByText('Headings in contents: 3', { exact: true })).toBeVisible()
  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected)
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('table-of-contents.md')
  expect(readFileSync(await download.path(), 'utf8')).toBe(expected)
  expect(requests).toEqual([])

  await f.last.selectOption('2')
  await expect(f.output).toHaveCount(0)
  await f.generate.click()
  await expect(f.output).toHaveValue('- [Install](#install-1)\n- [API reference](#api-reference)\n')
})

test('reports missing source, invalid range and no matching headings, then resets all controls', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.generate.click()
  await expect(f.error).toHaveText(f.t.errors.required)
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')

  await f.button(f.workbench.example).click()
  await expect(f.source).toHaveValue(f.t.exampleSource)
  await f.generate.click()
  await expect(f.output).toHaveValue(/#installation-1\)/)
  await f.first.selectOption('5')
  await expect(f.output).toHaveCount(0)
  await expect(f.button(f.workbench.download)).toHaveCount(0)
  await f.generate.click()
  await expect(f.error).toHaveText(f.t.errors.levelRange)
  await expect(f.last).toBeFocused()
  await expect(f.last).toHaveAccessibleDescription(f.t.errors.levelRange)
  await f.last.selectOption('6')
  await f.generate.click()
  await expect(f.error).toHaveText(f.t.errors.noHeadings)
  await expect(f.source).toBeFocused()

  await f.button(f.workbench.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.first).toHaveValue('2')
  await expect(f.last).toHaveValue('4')
  await expect(f.error).toHaveCount(0)
  await expect(f.tool.getByRole('status')).toHaveText(f.t.waiting)
})

test('finds the tool in the localized catalog, the complete category and keyboard search', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await page.getByTestId('tool-search').fill('文档目录')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-frontend').click()
  await sidebar.getByTestId('sidebar-browse-frontend').click()
  await expect(page.getByTestId('category-frontend')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('readme toc')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('localizes the form, errors, result and expandable FAQ in all twelve languages', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path)
    const f = controls(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await expect(f.first).toHaveValue('2')
    await expect(f.last).toHaveValue('4')
    await f.generate.click()
    await expect(f.error).toHaveText(f.t.errors.required)
    await f.button(f.workbench.example).click()
    await expect(f.source).toHaveValue(f.t.exampleSource)
    await f.generate.click()
    await expect(f.tool.getByText(f.t.summary.replace('{count}', new Intl.NumberFormat(locale).format(4)), { exact: true })).toBeVisible()
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveValue(/-1\)\n$/)
    if (locale === 'ar') await expect(f.output).toHaveValue(/\(#التثبيت-1\)/)
    await expect(f.button(f.workbench.download)).toBeEnabled()

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/markdownToc\.|tools\.markdown-toc-generator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('fits on desktop and mobile in light and dark themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.workbench.example).click()
  await f.generate.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.output).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
