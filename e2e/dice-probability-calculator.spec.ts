import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'dice-probability-calculator'
const route = `/tools/${id}`
const csvHeader = 'total,outcomes,probability_percent,at_least_outcomes,at_least_percent'

function messages(locale: Locale) {
  const read = (group: string) => JSON.parse(readFileSync(new URL(
    `../src/i18n/messages/${group}-additions/${locale}.json`, import.meta.url,
  ), 'utf8'))
  const dictionary = read(id)
  return { copy: dictionary.diceProbability, content: dictionary.tools[id], shared: read('core').workbench }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
}

test('finds the tool in the category and keyboard search, then copies and downloads exact counts', async ({ page }, info) => {
  const { copy, shared } = messages('en')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors: string[] = []
  const apiCalls: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiCalls.push(request.url())
  })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-developer')
  await category.press('Enter')
  const preview = category.locator('..').locator('a[href^="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').press('Enter')
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const tools = visibleToolsConfig.find(group => group.id === 'developer')!.tools
  const toolIndex = tools.findIndex(tool => tool.id === id)
  expect(toolIndex).toBeGreaterThanOrEqual(8)
  for (let visited = 36; visited <= toolIndex; visited += 36) {
    await page.getByRole('button', { name: 'Next', exact: true }).press('Enter')
  }
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('dice odds')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${route}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === route)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const count = tool.getByRole('textbox', { name: copy.count, exact: true })
  const target = tool.getByRole('textbox', { name: copy.target, exact: true })
  const output = tool.getByTestId('tool-output')
  await button(copy.calculate).press('Enter')
  await expect(count).toBeFocused()
  await expect(count).toHaveAccessibleDescription(copy.errors.count)
  await expect(tool.getByRole('alert')).toHaveText(copy.errors.count)
  await button(shared.example).press('Enter')
  await target.press('Enter')
  await expect(tool.getByTestId('dice-probability')).toHaveText('58.333333%')
  await expect(tool.getByText('At or above the target: 21 of 36 outcomes.')).toBeVisible()
  const csv = (await output.inputValue()).replaceAll('\n', '\r\n')
  expect(csv.split('\r\n')).toHaveLength(12)
  expect(csv.split('\r\n')[0]).toBe(csvHeader)
  expect(csv.split('\r\n')[6]).toBe('7,6,16.666667,21,58.333333')

  await button(shared.copy).press('Enter')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(csv)
  const pending = page.waitForEvent('download')
  await button(shared.download).press('Enter')
  const download = await pending
  expect(download.suggestedFilename()).toBe('dice-probabilities.csv')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(csv)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  await target.fill('13')
  await expect(output).toHaveCount(0)
  await target.press('Enter')
  await expect(tool.getByTestId('dice-probability')).toHaveText('0%')
  await count.fill('20')
  await tool.getByRole('textbox', { name: copy.sides, exact: true }).fill('100')
  await target.fill('2000')
  await target.press('Enter')
  await expect(tool.getByTestId('dice-probability')).toHaveText('<0.000001%')
  expect((await output.inputValue()).split('\n').at(-1)).toBe('2000,1,0,1,0')
  await target.fill('21')
  await target.press('Enter')
  await expect(tool.getByTestId('dice-probability')).toHaveText('>99.999999%')
  await button(shared.clear).press('Enter')
  await expect(count).toBeFocused()
  await expect(count).toBeEmpty()
  await expect(output).toHaveCount(0)

  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await page.reload()
    await expect(card).toBeVisible()
  }
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  expect(errors).toEqual([])
  expect(apiCalls).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile search, calculation, validation and FAQ`, async ({ page }, info) => {
    const { content, copy, shared } = messages(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl || locale === 'de' ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(content.name)
    const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: content.name, exact: true })
    await expect(link).toHaveAttribute('href', prefix + route)
    await link.click()
    const heading = page.locator('main h1')
    await expect(heading).toHaveText(content.name)
    expect(await heading.evaluate(element => {
      const bounds = element.getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(element)
      return Array.from(range.getClientRects()).every(rect => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1)
    })).toBe(true)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og-image\.png$/)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /\/og-image\.png$/)

    const tool = page.locator(`[data-tool="${id}"]`)
    const button = (name: string) => tool.getByRole('button', { name, exact: true })
    const target = tool.getByRole('textbox', { name: copy.target, exact: true })
    const output = tool.getByRole('textbox', { name: copy.distribution, exact: true })
    await button(shared.example).click()
    await expect(target).toHaveValue('7')
    await expect(target).toHaveAttribute('dir', 'ltr')
    if (rtl) await target.fill('٧')
    await button(copy.calculate).click()
    await expect(output).toHaveValue(/7,6,16\.666667,21,58\.333333/)
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveCSS('white-space', 'pre')
    await expect(tool).not.toContainText(/diceProbability\.|workbench\./)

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
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })

    await target.fill('7.5')
    await button(copy.calculate).click()
    await expect(target).toBeFocused()
    await expect(target).toHaveAttribute('aria-invalid', 'true')
    await expect(target).toHaveAccessibleDescription(copy.errors.target)
    await expect(tool.getByRole('alert')).toHaveText(copy.errors.target)
    await expect(output).toHaveCount(0)
    await checkWidth(page)
    if (rtl) {
      await expect(tool.getByRole('alert')).toBeInViewport({ ratio: 1 })
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), animations: 'disabled' })
    }
  })
}
