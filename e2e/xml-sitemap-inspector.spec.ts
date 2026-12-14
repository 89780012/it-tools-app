import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'xml-sitemap-inspector'
const path = `/tools/${id}`
const origin = 'https://www.toolkitpub.com'
const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
type Dictionary = typeof import('../src/i18n/messages/xml-sitemap-inspector-additions/en.json')
type Workbench = typeof import('../src/i18n/messages/core-additions/en.json')['workbench']

function messages(locale: string) {
  const { tools, xmlSitemap } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Dictionary
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as { workbench: Workbench }
  return { meta: tools[id], t: xmlSitemap, workbench }
}

test('full category, keyboard search, report pagination, filtering, exports and saved views', async ({ page }, info) => {
  const { t, workbench } = messages('en')
  const errors: string[] = []
  const exampleRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (new URL(request.url()).hostname === 'example.com') exampleRequests.push(request.url())
  })
  const category = visibleToolsConfig.find(group => group.id === 'developer')!
  const categoryPage = Math.floor(category.tools.findIndex(tool => tool.id === id) / 36) + 1
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const group = sidebar.getByTestId('sidebar-category-developer')
  await group.click()
  await expect(group.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  for (let number = 1; number < categoryPage; number++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  for (const query of ['sitemapindex', '站点地图']) {
    await search.getByRole('textbox').fill(query)
    await expect(search.locator(`a[href="${path}"]`)).toBeVisible()
  }
  await page.keyboard.press('ArrowDown')
  await expect(search.locator(`a[href="${path}"]`)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(search).toBeHidden()

  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByRole('textbox', { name: t.source })
  const inspect = tool.getByRole('button', { name: t.inspect, exact: true })
  const output = tool.getByRole('textbox', { name: t.report })
  const table = tool.getByRole('table', { name: t.entries })
  await inspect.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
  await expect(input).toBeFocused()
  const urls = Array.from({ length: 26 }, (_, index) => `<s:sitemap><s:loc>https://example.com/map-${index + 1}.xml</s:loc></s:sitemap>`)
  await input.fill(`<s:sitemapindex xmlns:s="${namespace}">${urls.join('')}<s:sitemap/></s:sitemapindex>`)
  await inspect.press('Enter')
  await expect(table.getByRole('row')).toHaveCount(26)
  await expect(table.getByText('https://example.com/map-26.xml')).toHaveCount(0)
  await tool.getByRole('button', { name: t.next, exact: true }).press('Enter')
  await expect(table.getByRole('row')).toHaveCount(3)
  await expect(table.getByText('https://example.com/map-26.xml')).toBeVisible()
  await expect(table.getByText(t.statuses.missing)).toBeVisible()
  await expect(tool.getByRole('button', { name: t.next, exact: true })).toBeDisabled()
  await tool.getByRole('checkbox', { name: t.issuesOnly }).press('Space')
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table.getByText(t.statuses.missing)).toBeVisible()
  const content = await output.inputValue()
  expect(JSON.parse(content)).toMatchObject({ kind: 'sitemapindex', total: 27, counts: { valid: 26, missing: 1 } })
  expect(JSON.parse(content).entries).toHaveLength(27)
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(content)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('sitemap-report.json')
  expect(readFileSync((await file.path())!, 'utf8')).toBe(content)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await page.screenshot({ path: info.outputPath('en-desktop-filtered-index.png'), fullPage: true })

  await input.fill(`<urlset xmlns="${namespace}"><url><loc>https://example.com/</loc></url></urlset>`)
  await expect(output).toHaveCount(0)
  await inspect.click()
  await tool.getByRole('checkbox', { name: t.issuesOnly }).check()
  await expect(tool.getByText(t.noIssues)).toBeVisible()
  await input.fill(`<!DOCTYPE urlset SYSTEM "https://example.com/sitemap.dtd"><urlset xmlns="${namespace}"/>`)
  await inspect.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.doctype)
  await expect(input).toBeFocused()
  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await expect(output).toHaveCount(0)
  expect(exampleRequests).toEqual([])
  expect(errors).toEqual([])

  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId(`tool-card-${id}`).getByRole('link')).toHaveAttribute('href', `/zh${path}`)
})

for (const locale of locales) {
  test(`${locale} mobile search, translated results, error, FAQ and metadata`, async ({ page }, info) => {
    const { meta, t, workbench } = messages(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: meta.name })
    await expect(link).toHaveAttribute('href', `${prefix}${path}`)
    await link.click()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${origin}${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', meta.meta.title)
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `${origin}${prefix}${path}`)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', meta.meta.description)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', `${origin}/og-image.png`)

    const tool = page.locator(`[data-tool="${id}"]`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    const input = tool.getByRole('textbox', { name: t.source })
    await expect(input).toHaveAttribute('dir', 'ltr')
    await input.fill('<urlset><url>')
    await tool.getByRole('button', { name: t.inspect, exact: true }).click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.xml)
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toBeFocused()
    if (locale === 'en') await tool.locator('form').screenshot({ path: info.outputPath('en-mobile-xml-error.png') })
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(input).toBeFocused()
    await tool.getByRole('button', { name: t.inspect, exact: true }).click()
    const output = tool.getByRole('textbox', { name: t.report })
    expect(JSON.parse(await output.inputValue())).toMatchObject({
      kind: 'urlset', total: 4, counts: { valid: 2, invalid: 1, duplicate: 1 },
    })
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(tool.locator('[data-entry-status="duplicate"]')).toHaveText(t.statuses.duplicate)
    await expect(tool.locator('[data-entry-status="invalid"]')).toHaveText(t.statuses.invalid)
    await expect(tool.getByRole('table')).toContainText('https://example.com/products?a=1&b=2')
    await expect(page.locator('[data-tool-help="introduction"]')).toHaveText(meta.introduction)
    await expect(page.locator('[data-tool-help="step"]')).toHaveText(meta.usage)
    for (const control of [t.source, t.inspect, t.issuesOnly, workbench.example, workbench.copy, workbench.download, workbench.clear]) {
      expect(meta.usage.join(' ')).toContain(control)
    }
    const faq = page.getByRole('button', { name: meta.faq[0].question, exact: true })
    const answer = page.locator('[data-tool-help="answer"]').first()
    await expect(answer).toBeHidden()
    await faq.press('Enter')
    await expect(faq).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(answer).toHaveText(meta.faq[0].answer)
    await expect.poll(() => answer.evaluate(element => {
      const content = element.closest<HTMLElement>('[data-slot="collapsible-content"]')!
      return content.clientHeight >= content.scrollHeight - 1
    })).toBe(true)
    expect(await page.locator('body').innerText()).not.toMatch(/xmlSitemap\.|tools\.xml-sitemap-inspector\./)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    expect(errors).toEqual([])
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-report.png`), fullPage: true })
  })
}

test('light and dark layouts contain long URLs on narrow and desktop screens in LTR and RTL', async ({ page }, info) => {
  const location = `https://example.com/${'a'.repeat(1500)}`
  for (const locale of ['en', 'ar']) {
    const { t } = messages(locale)
    for (const width of [320, 1440]) {
      for (const theme of ['light', 'dark'] as const) {
        await page.setViewportSize({ width, height: 900 })
        await page.emulateMedia({ colorScheme: theme })
        await page.goto(`${locale === 'ar' ? '/ar' : ''}${path}`)
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
        const tool = page.locator(`[data-tool="${id}"]`)
        await tool.getByRole('textbox', { name: t.source }).fill(`<urlset xmlns="${namespace}"><url><loc>${location}</loc></url></urlset>`)
        await tool.getByRole('button', { name: t.inspect, exact: true }).click()
        const cell = tool.getByRole('cell').filter({ hasText: /^https:/ })
        await expect(cell).toHaveText(`${location.slice(0, 256)}…`)
        await expect(cell.locator('p')).toHaveAttribute('dir', 'ltr')
        await expect(cell.locator('p')).toHaveCSS('-webkit-line-clamp', '3')
        const { entries } = JSON.parse(await tool.getByRole('textbox', { name: t.report }).inputValue())
        expect(entries[0].location).toBe(location)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}.png`), fullPage: true })
      }
    }
  }
})
