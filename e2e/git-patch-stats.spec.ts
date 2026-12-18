import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'
import { gitPatchExample, patchFileLimit, patchTextLimit } from '../src/lib/git-patch-stats'

const id = 'git-patch-stats'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/git-patch-stats-additions/en.json')
type CoreMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function labels(locale: Locale) {
  const { tools, gitPatchStats } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Messages
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as CoreMessages
  return { guide: tools[id], t: gitPatchStats, workbench }
}

function controls(page: Page, locale: Locale) {
  const { t, workbench } = labels(locale)
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool,
    input: tool.getByRole('textbox', { name: t.source, exact: true }),
    output: tool.getByRole('textbox', { name: t.report, exact: true }),
    analyze: tool.getByRole('button', { name: t.analyze, exact: true }),
    example: tool.getByRole('button', { name: workbench.example, exact: true }),
    clear: tool.getByRole('button', { name: workbench.clear, exact: true }),
    table: tool.getByRole('table', { name: t.fileChanges, exact: true }),
  }
}

async function openFaq(page: Page, locale: Locale) {
  const item = labels(locale).guide.faq[0]
  const question = page.getByRole('button', { name: item.question, exact: true })
  const answer = page.getByText(item.answer, { exact: true })
  await expect(question).toHaveAttribute('aria-expanded', 'false')
  await expect(answer).toBeHidden()
  await question.press('Enter')
  await expect(question).toHaveAttribute('aria-expanded', 'true')
  await expect(answer).toBeVisible()
  await expect.poll(() => answer.evaluate(element => {
    const content = element.closest<HTMLElement>('[data-slot="collapsible-content"]')!
    return content.clientHeight >= content.scrollHeight - 1
  })).toBe(true)
}

const exampleTotals = { fileCount: 3, binaryFiles: 1, additions: 2, deletions: 1 }
const brokenPatch = gitPatchExample.replace('+Thanks for reviewing.\n', '')

test('desktop category and keyboard search, exports, paging and saved views', async ({ page }, info) => {
  const { guide, t, workbench } = labels('en')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')

  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developerTools = visibleToolsConfig.find(group => group.id === 'developer')!.tools
  const toolPage = Math.floor(developerTools.findIndex(tool => tool.id === id) / 36) + 1
  for (let current = 1; current < toolPage; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link', { name: guide.name, exact: true })).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  await search.fill('Git 补丁统计')
  const match = dialog.getByRole('link', { name: new RegExp(guide.name) })
  await expect(match).toHaveAttribute('href', route)
  await search.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

  const { tool, input, output, table, analyze, example, clear } = controls(page, 'en')
  await analyze.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.empty)
  await expect(input).toBeFocused()
  await example.click()
  await expect(input).toBeFocused()
  await input.press('Tab')
  await expect(analyze).toBeFocused()
  await analyze.press('Enter')
  const report = await output.inputValue()
  expect(JSON.parse(report)).toMatchObject(exampleTotals)
  await expect(table.getByRole('row', { name: /docs\/handbook\.md/ })).toContainText(t.statuses.renamed)
  await expect(table.getByRole('row', { name: /assets\/logo\.png/ })).toContainText(t.binary)
  await expect(table.getByRole('columnheader', { name: t.addedLines })).toBeVisible()
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('git-patch-stats.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)

  const manyFiles = Array.from({ length: 21 }, (_, index) => {
    const path = `new-${index + 1}.txt`
    return `diff --git a/${path} b/${path}\nnew file mode 100644\n`
  }).join('')
  await input.fill(manyFiles)
  await expect(output).toHaveCount(0)
  await analyze.click()
  expect(JSON.parse(await output.inputValue()).files).toHaveLength(21)
  await expect(table.locator('tbody tr')).toHaveCount(20)
  const paging = tool.getByRole('navigation', { name: t.fileChanges })
  await paging.getByRole('button', { name: t.next }).press('Enter')
  await expect(table.locator('tbody tr')).toHaveCount(1)
  await expect(table.getByRole('rowheader')).toHaveText('new-21.txt')
  await expect(paging.getByRole('button', { name: t.next })).toBeDisabled()
  await paging.getByRole('button', { name: t.previous }).click()
  await expect(table.getByRole('rowheader').first()).toHaveText('new-1.txt')

  await example.click()
  await analyze.click()
  await openFaq(page, 'en')
  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(report)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('desktop-dark.png'), fullPage: true })
  await clear.click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await expect(output).toHaveCount(0)
  await expect(table).toHaveCount(0)

  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('view-recent').click()
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  expect(errors).toEqual([])
})

test.describe('mobile localization', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} catalog discovery, patch analysis, localized error and FAQ`, async ({ page }, info) => {
      const { guide, t } = labels(locale)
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
      expect(scripts.filter(asset => asset.startsWith('/assets/messages-'))).toEqual([
        expect.stringMatching(`/messages-${locale}-`),
      ])
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(false)
      await link.click()

      const { tool, input, output, table, analyze, example } = controls(page, locale)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(theme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${route}`)
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(true)

      await input.fill(brokenPatch)
      await analyze.click()
      const format = new Intl.NumberFormat(locale)
      const error = t.errors.hunk.replace('{line}', format.format(5))
      const hint = t.hint.replace('{chars}', format.format(patchTextLimit)).replace('{files}', format.format(patchFileLimit))
      await expect(tool.getByRole('alert')).toHaveText(error)
      await expect(input).toBeFocused()
      await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(input).toHaveAccessibleDescription(`${hint} ${error}`)
      await expect(output).toHaveCount(0)
      if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true })

      await example.click()
      await expect(input).toBeFocused()
      await expect.poll(() => input.evaluate(field => ({
        caret: (field as HTMLTextAreaElement).selectionStart,
        scroll: field.scrollTop,
      }))).toEqual({ caret: 0, scroll: 0 })
      await analyze.click()
      expect(JSON.parse(await output.inputValue())).toMatchObject(exampleTotals)
      await expect(table.locator('tbody tr')).toHaveCount(3)
      await expect(tool.getByText(t.statuses.renamed, { exact: true })).toBeVisible()
      const renamedPath = table.getByText('docs/handbook.md', { exact: true })
      expect(await renamedPath.evaluate(path => path.clientHeight >= path.scrollHeight - 1)).toBe(true)
      for (const field of [input, output, table.getByText('src/greeting.txt', { exact: true })]) {
        await expect(field).toHaveAttribute('dir', 'ltr')
      }
      await openFaq(page, locale)
      expect(await page.locator('body').innerText()).not.toMatch(/(?:gitPatchStats|tools\.git-patch-stats)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-${theme}.png`), fullPage: true })
      expect(errors).toEqual([])
    })
  }
})
