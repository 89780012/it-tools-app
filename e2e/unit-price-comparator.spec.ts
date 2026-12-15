import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'unit-price-comparator'
const path = `/tools/${id}`
const origin = 'https://www.toolkitpub.com'
const selector = `[data-tool="${id}"]`
type Dictionary = typeof import('../src/i18n/messages/unit-price-comparator-additions/en.json')
type Workbench = typeof import('../src/i18n/messages/core-additions/en.json')['workbench']
type HelpHeadings = Pick<typeof import('../src/i18n/messages/en.json')['seo'],
  'tool_introduction' | 'frequently_asked_questions'>
type UsageHeading = typeof import('../src/i18n/messages/tool-guides-additions/en.json')['seo']

function messages(locale: string) {
  const { tools, unitPrice } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Dictionary
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as { workbench: Workbench }
  const { seo } = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')) as { seo: HelpHeadings }
  const { seo: usage } = JSON.parse(readFileSync(`src/i18n/messages/tool-guides-additions/${locale}.json`, 'utf8')) as { seo: UsageHeading }
  return { guide: tools[id], t: unitPrice, workbench, seo: { ...seo, ...usage } }
}

test('desktop full category, keyboard search, mixed packaging, JSON export and saved views', async ({ page }, info) => {
  const { t, workbench } = messages('en')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const category = page.getByTestId('sidebar-category-developer')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await page.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developer = visibleToolsConfig.find(group => group.id === 'developer')!
  const categoryIndex = developer.tools.findIndex(tool => tool.id === id)
  for (let i = 0; i < Math.floor(categoryIndex / 36); i++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(page.locator('main a[href="/tools/weighted-average-calculator"]')).toBeVisible()

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${path}"]`)
  for (const term of ['bulk multipack', '每百克']) {
    await search.fill(term)
    await expect(match).toBeVisible()
  }
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  const tool = page.locator(selector)
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(tool.getByRole('combobox', { name: t.basis })).toBeFocused()
  const submit = tool.getByRole('button', { name: t.compare })
  await submit.press('Enter')
  const table = tool.getByRole('table', { name: t.bases.per100g })
  await expect(table.getByRole('cell')).toHaveText(['0.62', '0.650364', '0.72'])
  const output = tool.getByRole('textbox', { name: t.report })
  const json = await output.inputValue()
  expect(JSON.parse(json)).toMatchObject({
    basis: 'per100g', lowestOffers: [2], offers: [
      { offer: 2, packs: 2, unit: 'kg', unitPrice: '0.62' },
      { offer: 3, packs: 1, unit: 'lb', unitPrice: '0.650364' },
      { offer: 1, packs: 1, unit: 'g', unitPrice: '0.72' },
    ],
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('unit-price-comparison.json')
  expect(readFileSync((await file.path())!, 'utf8')).toBe(json)
  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('en-desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(json)
  await page.screenshot({ path: info.outputPath('en-desktop-dark.png') })

  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(tool.getByRole('group')).toHaveCount(2)
  await expect(tool.getByRole('textbox', { name: t.price }).first()).toHaveValue('')
  await expect(tool.getByRole('textbox', { name: t.packs }).first()).toHaveValue('1')
  await expect(output).toHaveCount(0)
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
  expect(errors).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile search, successful comparison, field error and open FAQ`, async ({ page }, info) => {
    const { guide, t, workbench, seo } = messages(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const colorScheme = locale === 'ar' ? 'dark' : 'light'
    const width = locale === 'ar' ? 320 : 390
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ colorScheme })
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(guide.name)
    const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name })
    await expect(link).toHaveAttribute('href', `${prefix}${path}`)
    await link.click()
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
    await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${origin}${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', guide.meta.description)

    const tool = page.locator(selector)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
    const submit = tool.getByRole('button', { name: t.compare })
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 })
    const second = tool.getByRole('group', { name: t.offer.replace('{number}', number.format(2)) })
    const secondPrice = second.getByRole('textbox', { name: t.price })
    if (locale === 'ar') await secondPrice.fill('٦٫٢٠')
    if (locale === 'hi') await secondPrice.fill('६,२०')
    await submit.press('Enter')
    await expect(tool.getByRole('status').first()).toHaveText(t.winner.replace('{number}', number.format(2)))
    const result = tool.getByRole('table', { name: t.bases.per100g })
    await expect(result.getByRole('cell')).toHaveText([0.62, 0.650364, 0.72].map(value => number.format(value)))
    const output = tool.getByRole('textbox', { name: t.report })
    await expect(output).toHaveAttribute('dir', 'ltr')
    expect(JSON.parse(await output.inputValue())).toMatchObject({ basis: 'per100g', lowestOffers: [2] })

    const quantity = second.getByRole('textbox', { name: t.quantity })
    await quantity.fill('0')
    await expect(output).toHaveCount(0)
    await submit.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.quantity)
    await expect(quantity).toHaveAttribute('aria-invalid', 'true')
    await expect(quantity).toBeFocused()
    await expect(quantity).toHaveAccessibleDescription(`${t.errors.quantity} ${t.hint}`)
    await expect(output).toHaveCount(0)
    if (locale === 'en') {
      await second.evaluate(fieldset => fieldset.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await second.screenshot({ path: info.outputPath('en-mobile-error.png') })
    }
    await quantity.fill('0.5')
    await submit.click()
    await expect(result).toBeVisible()

    await expect(page.locator('[data-tool-help="introduction-heading"]')).toHaveText(seo.tool_introduction)
    await expect(page.locator('[data-tool-help="introduction"]')).toHaveText(guide.introduction)
    await expect(page.locator('[data-tool-help="usage-heading"]')).toHaveText(seo.tool_usage)
    await expect(page.locator('[data-tool-help="step"]')).toHaveText(guide.usage)
    await expect(page.locator('[data-tool-help="faq-heading"]')).toHaveText(seo.frequently_asked_questions)
    const faq = page.getByRole('button', { name: guide.faq[0].question, exact: true })
    const answer = page.locator('[data-tool-help="answer"]').first()
    await expect(answer).toBeHidden()
    await faq.press('Enter')
    await expect(faq).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(answer).toHaveText(guide.faq[0].answer)
    await expect.poll(() => answer.evaluate(element => {
      const content = element.closest<HTMLElement>('[data-slot="collapsible-content"]')!
      return content.clientHeight >= content.scrollHeight - 1
    })).toBe(true)
    expect(await page.locator('body').innerText()).not.toMatch(/(?:unitPrice|tools\.unit-price-comparator)\.[\w-]+/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    expect(errors).toEqual([])
    if (locale === 'ar' || locale === 'zh') {
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-${colorScheme}.png`), fullPage: true })
    }
  })
}

test('US volume tie, decimal item count rejection, and adding or removing up to eight offers', async ({ page }) => {
  const { t } = messages('en')
  const response = await page.goto(path)
  const html = await response!.text()
  if (html.includes('data-seo="true"')) expect(html).toContain(`data-tool="${id}"`)
  const tool = page.locator(selector)
  const basis = tool.getByRole('combobox', { name: t.basis })
  const fieldsets = tool.getByRole('group')
  const submit = tool.getByRole('button', { name: t.compare })
  const add = tool.getByRole('button', { name: t.add })
  await basis.selectOption('perL')
  for (const [index, quantity, unit] of [[0, '128', 'flOzUS'], [1, '1', 'galUS']] as const) {
    const group = fieldsets.nth(index)
    await group.getByRole('textbox', { name: t.price }).fill('4')
    await group.getByRole('textbox', { name: t.quantity }).fill(quantity)
    await group.getByRole('combobox', { name: t.unit }).selectOption(unit)
  }
  await submit.press('Enter')
  await expect(tool.getByRole('status').first()).toHaveText(t.tie.replace('{number}', '2'))
  await expect(tool.getByRole('table').getByRole('cell')).toHaveText(['1.056688', '1.056688'])
  await expect(tool.getByRole('table').getByText(t.lowest, { exact: true })).toHaveCount(2)

  await basis.selectOption('per100mL')
  await expect(fieldsets.first().getByRole('textbox', { name: t.quantity })).toHaveValue('128')
  await basis.selectOption('perItem')
  const quantity = fieldsets.first().getByRole('textbox', { name: t.quantity })
  await expect(quantity).toHaveValue('')
  await expect(fieldsets.first().getByRole('textbox', { name: t.price })).toHaveValue('4')
  await expect(tool.getByRole('combobox', { name: t.unit })).toHaveCount(0)
  await expect(tool.getByRole('table')).toHaveCount(0)
  await quantity.fill('1.5')
  await submit.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(t.errors.itemQuantity)
  await expect(quantity).toBeFocused()
  await quantity.fill('3')
  await fieldsets.nth(1).getByRole('textbox', { name: t.quantity }).fill('4')
  await submit.press('Enter')
  await expect(tool.getByRole('table', { name: t.bases.perItem }).getByRole('cell')).toHaveText(['1', '1.333333'])
  await fieldsets.first().getByRole('textbox', { name: t.price }).fill('0.000001')
  await fieldsets.nth(1).getByRole('textbox', { name: t.price }).fill('0')
  await submit.press('Enter')
  await expect(tool.getByRole('table', { name: t.bases.perItem }).getByRole('cell')).toHaveText(['0', '< 0.000001'])

  for (let size = 3; size <= 8; size++) {
    await add.press('Enter')
    await expect(fieldsets).toHaveCount(size)
    await expect(fieldsets.last().getByRole('textbox', { name: t.price })).toBeFocused()
  }
  await expect(add).toBeDisabled()
  await tool.getByRole('button', { name: t.removeOffer.replace('{number}', '4') }).press('Enter')
  await expect(fieldsets).toHaveCount(7)
  await expect(add).toBeEnabled()
  await expect(basis).toBeFocused()
})
