import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'graphql-formatter'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/graphql-formatter-additions/en.json')
type SharedMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function fields(page: Page, locale: Locale = 'en') {
  const { tools, graphqlFormatter: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench: shared } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as SharedMessages
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, shared, guide: tools[id],
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    indent: tool.getByRole('combobox', { name: t.indent, exact: true }),
    output: tool.getByRole('textbox', { name: t.output, exact: true }),
    error: tool.getByRole('alert'),
  }
}

test('formats operations by keyboard, copies and downloads identical text, and resets the workspace', async ({ page }) => {
  await page.goto(route)
  const f = fields(page)
  await expect(f.tool.getByText(f.t.empty)).toBeVisible()
  await f.source.fill('query Order($id:ID!){order(id:$id){id total}}')
  await f.source.press('Tab')
  await expect(f.indent).toBeFocused()
  await f.indent.press('End')
  await expect(f.indent).toHaveValue('4')
  await page.keyboard.press('Tab')
  await expect(f.button(f.shared.format)).toBeFocused()
  await page.keyboard.press('Enter')
  const expected = 'query Order($id: ID!) {\n    order(id: $id) {\n        id\n        total\n    }\n}\n'
  await expect(f.output).toHaveValue(expected)
  await expect(f.tool.getByText(f.t.ready)).toBeVisible()
  await f.button(f.shared.copy).click()
  await expect(f.tool.getByText(f.shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected)
  const [download] = await Promise.all([
    page.waitForEvent('download'), f.button(f.shared.download).click(),
  ])
  expect(download.suggestedFilename()).toBe('formatted.graphql')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(expected)
  await f.button(f.shared.clear).press('Enter')
  await expect(f.source).toHaveValue('')
  await expect(f.source).toBeFocused()
  await expect(f.indent).toHaveValue('2')
  await expect(f.output).toHaveCount(0)
})

test('reports empty, malformed and oversized inputs, then recovers with SDL', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(route)
  const f = fields(page)
  await f.button(f.shared.format).click()
  await expect(f.error).toHaveText(f.t.errors.required)
  await expect(f.source).toBeFocused()
  await f.button(f.shared.example).click()
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue(/fragment CardFields/)
  await f.button(f.shared.format).click()
  await expect(f.output).toHaveValue(/\n    \.\.\.CardFields/)
  await f.indent.selectOption('4')
  await expect(f.button(f.shared.download)).toHaveCount(0)
  await f.button(f.shared.format).click()
  await expect(f.output).toHaveValue(/\n        \.\.\.CardFields/)

  await f.source.fill('query {\n  viewer( }')
  await expect(f.output).toHaveCount(0)
  await f.button(f.shared.format).click()
  const syntax = f.t.errors.syntax.replace('{line}', '2').replace('{column}', '11')
  await expect(f.error).toHaveText(syntax)
  await expect(f.source).toHaveAccessibleDescription(`${f.t.hint.replace('{limit}', '50,000')} ${syntax}`)
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toBeFocused()

  await f.source.fill('x'.repeat(50_001))
  await expect(f.error).toHaveCount(0)
  await f.button(f.shared.format).click()
  await expect(f.error).toHaveText(f.t.errors.textLimit.replace('{limit}', '50,000'))
  await f.source.fill('type Query{product(id:ID!):Product}\ntype Product{id:ID! name:String!}')
  await f.button(f.shared.format).click()
  await expect(f.output).toHaveValue('type Query {\n    product(id: ID!): Product\n}\ntype Product {\n    id: ID!\n    name: String!\n}\n')
  await expect(f.source).not.toHaveAttribute('aria-invalid')
  await expect(f.error).toHaveCount(0)
  expect(errors).toEqual([])
})

test('finds the formatter through localized search, full category, favorites and recent history', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  const search = page.getByTestId('tool-search')
  await page.goto('/zh')
  await search.fill('GraphQL 格式化工具')
  await expect(card.getByRole('link', { name: 'GraphQL 格式化工具' })).toHaveAttribute('href', `/zh${route}`)
  await page.goto('/')
  await search.fill('Schema Definition Language')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  await search.fill('')
  await page.getByTestId('category-api').click()
  await expect(card.getByRole('link')).toBeVisible()

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Schema Definition Language')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', route)
  const favorite = page.getByTestId('tool-page-favorite')
  await favorite.click()
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('localizes the tool, syntax errors and expandable FAQ in all 12 languages', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const locale of locales) {
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${prefix}${route}`)
    const f = fields(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await f.source.fill('query {\n  viewer( }')
    await f.button(f.shared.format).click()
    const numbers = new Intl.NumberFormat(locale)
    await expect(f.error).toHaveText(f.t.errors.syntax.replace('{line}', numbers.format(2)).replace('{column}', numbers.format(11)))
    await f.button(f.shared.example).click()
    await f.button(f.shared.format).click()
    await expect(f.output).toHaveValue(/fragment CardFields on Product \{/)
    await expect(f.source).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    await expect(f.button(f.shared.copy)).toBeVisible()
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    await expect(page.getByText(f.guide.usage[0], { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    const answer = page.getByText(faq.answer, { exact: true })
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport()
    await expect(f.tool).not.toContainText(/graphqlFormatter\.|tools\.graphql-formatter\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
})

test('lays out the input and result on mobile and desktop in both themes', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(route)
  const f = fields(page)
  await f.button(f.shared.example).click()
  await f.button(f.shared.format).click()
  await expect(f.output).toBeVisible()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      const source = (await f.source.boundingBox())!
      const output = (await f.output.boundingBox())!
      if (width === 390) {
        expect(output.x).toBeCloseTo(source.x, 0)
        expect(output.y).toBeGreaterThan(source.y + source.height)
      } else {
        expect(output.x).toBeGreaterThan(source.x + source.width)
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
