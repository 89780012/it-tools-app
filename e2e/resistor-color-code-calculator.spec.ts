import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'resistor-color-code-calculator'
const path = `/tools/${id}`
type Dictionary = typeof import('../src/i18n/messages/resistor-color-code-calculator-additions/en.json')
type Workbench = typeof import('../src/i18n/messages/core-additions/en.json')['workbench']

function messages(locale: string) {
  const { tools, resistorColorCode } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Dictionary
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as { workbench: Workbench }
  return { meta: tools[id], t: resistorColorCode, workbench }
}

test('browse the full category, use global search, export and clear a manually entered resistor', async ({ page }) => {
  const { meta, t, workbench } = messages('en')
  const group = visibleToolsConfig.find(category => category.id === 'developer')!
  const cataloguePage = 1 + Math.floor(group.tools.findIndex(tool => tool.id === id) / 36)
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-developer').click()
  await expect(sidebar.getByTestId('sidebar-category-developer').locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  for (let current = 1; current < cataloguePage; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill(meta.name)
  await page.keyboard.press('ArrowDown')
  await expect(search.locator(`a[href="${path}"]`)).toBeFocused()
  await page.keyboard.press('Escape')

  const tool = page.locator(`[data-tool="${id}"]`)
  await tool.getByRole('combobox', { name: t.roles.first }).selectOption('yellow')
  await tool.getByRole('combobox', { name: t.roles.second }).selectOption('violet')
  await tool.getByRole('combobox', { name: t.roles.multiplier }).selectOption('red')
  await tool.getByRole('combobox', { name: t.roles.tolerance }).selectOption('gold')
  await tool.getByRole('button', { name: t.decode, exact: true }).press('Enter')
  await expect(tool.getByTestId('nominalOhms')).toHaveText('4,700 Ω')
  await expect(tool.getByTestId('minimumOhms')).toHaveText('4,465 Ω')
  await expect(tool.getByTestId('maximumOhms')).toHaveText('4,935 Ω')
  const output = tool.getByRole('textbox', { name: t.report, exact: true })
  const report = await output.inputValue()
  expect(JSON.parse(report)).toEqual({
    bandCount: 4, bands: ['yellow', 'violet', 'red', 'gold'], nominalOhms: 4700,
    tolerancePercent: 5, minimumOhms: 4465, maximumOhms: 4935, temperatureCoefficientPpmPerC: null,
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const downloadPromise = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('resistor-color-code.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)

  const count = tool.getByRole('combobox', { name: t.count })
  await count.selectOption('5')
  await expect(output).toHaveCount(0)
  await tool.getByRole('button', { name: t.decode, exact: true }).click()
  const third = tool.getByRole('combobox', { name: t.roles.third })
  await expect(third).toBeFocused()
  await expect(third).toHaveAccessibleDescription(t.missing)
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await tool.getByRole('button', { name: t.decode, exact: true }).click()
  expect(JSON.parse(await output.inputValue())).toMatchObject({ bandCount: 5, nominalOhms: 10000 })
  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(count).toHaveValue('4')
  await expect(count).toBeFocused()
  await expect(tool.getByRole('combobox', { name: t.roles.first })).toHaveValue('')
  await expect(output).toHaveCount(0)

  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
})

for (const locale of locales) {
  const { meta, t, workbench } = messages(locale)
  const prefix = locale === 'en' ? '' : `/${locale}`
  test(`${locale}: localized mobile search, incomplete and valid bands, and FAQ`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`))
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    const tool = page.locator(`[data-tool="${id}"]`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    const decode = tool.getByRole('button', { name: t.decode, exact: true })
    await decode.click()
    const first = tool.getByRole('combobox', { name: t.roles.first })
    await expect(tool.getByRole('alert')).toHaveText(t.missing)
    await expect(first).toHaveAttribute('aria-invalid', 'true')
    if (locale === 'en') await tool.locator('form').screenshot({ path: info.outputPath('en-390-invalid.png') })
    await tool.getByRole('combobox', { name: t.count }).selectOption('6')
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(tool.getByRole('combobox', { name: t.roles.temperature })).toHaveValue('brown')
    await decode.click()
    await expect(tool.getByText(t.ready, { exact: true })).toHaveAttribute('role', 'status')
    const output = tool.getByRole('textbox', { name: t.report, exact: true })
    expect(JSON.parse(await output.inputValue())).toMatchObject({
      bandCount: 6, nominalOhms: 10000, tolerancePercent: 1, temperatureCoefficientPpmPerC: 100,
    })
    await expect(tool.getByTestId('temperatureCoefficientPpmPerC')).toHaveAttribute('dir', 'ltr')
    await expect(tool.getByTestId('temperatureCoefficientPpmPerC')).toBeVisible()
    await expect(page.locator('[data-tool-help="introduction"]')).toContainText(meta.introduction)
    await expect(page.locator('[data-tool-help="step"]')).toHaveText(meta.usage)
    for (const label of [t.count, t.decode, t.roles.temperature, workbench.example, workbench.clear, workbench.copy, workbench.download]) {
      expect(meta.usage.join(' ')).toContain(label)
    }
    const question = page.getByRole('button', { name: meta.faq[0].question, exact: true })
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    const answer = page.locator('[data-tool-help="answer"]').first()
    await expect(answer).toHaveText(meta.faq[0].answer)
    await expect(answer).toBeVisible()
    expect(await page.locator('body').innerText()).not.toMatch(/resistorColorCode\.|tools\.resistor-color-code-calculator/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`${locale}-390-light.png`), fullPage: true, animations: 'disabled' })
  })
}

test('English and Arabic results fit at 320px and desktop in both themes', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const { t, workbench } = messages(locale)
    for (const width of [320, 1440]) {
      for (const theme of ['light', 'dark'] as const) {
        await page.setViewportSize({ width, height: 900 })
        await page.emulateMedia({ colorScheme: theme })
        await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
        const tool = page.locator(`[data-tool="${id}"]`)
        await tool.getByRole('button', { name: workbench.example, exact: true }).click()
        await tool.getByRole('button', { name: t.decode, exact: true }).click()
        await expect(tool.getByTestId('nominalOhms')).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}.png`), fullPage: true })
      }
    }
  }
})
