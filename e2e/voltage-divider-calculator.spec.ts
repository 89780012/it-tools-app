import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'voltage-divider-calculator'
const path = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/voltage-divider-calculator-additions/en.json')
type Workbench = typeof import('../src/i18n/messages/core-additions/en.json')['workbench']

function messages(locale: string) {
  const { tools, voltageDivider } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as { workbench: Workbench }
  return { meta: tools[id], t: voltageDivider, workbench }
}

test('find the divider from its category, calculate with keyboard, export, clear and return from saved views', async ({ page }) => {
  const { t, meta, workbench } = messages('en')
  const developer = visibleToolsConfig.find(category => category.id === 'developer')!
  const cataloguePage = 1 + Math.floor(developer.tools.findIndex(tool => tool.id === id) / 36)
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-category-developer').click()
  await expect(sidebar.getByTestId('sidebar-category-developer').locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-developer').click()
  for (let i = 1; i < cataloguePage; i++) {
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
  const load = tool.getByRole('textbox', { name: t.load, exact: true })
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(load).toHaveValue('10')
  const upperUnit = tool.getByRole('combobox', { name: t.unit.replace('{label}', t.upper), exact: true })
  await upperUnit.selectOption('MΩ')
  await tool.getByRole('textbox', { name: t.upper, exact: true }).fill('0.01')
  await load.press('Enter')
  await expect(tool.getByTestId('outputVolts')).toHaveText('4 V')
  await expect(tool.getByTestId('unloadedVolts')).toHaveText('6 V')
  await expect(tool.getByTestId('voltageDrop')).toHaveText('2 V')
  await expect(tool.getByText('800 µA', { exact: true })).toBeVisible()
  await expect(tool.getByText('6.4 mW', { exact: true })).toBeVisible()
  const output = tool.getByRole('textbox', { name: t.report, exact: true })
  const report = await output.inputValue()
  expect(JSON.parse(report)).toMatchObject({ outputVolts: 4, loadOhms: 10000, supplyAmps: 0.0008 })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const downloadPromise = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('voltage-divider.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)

  await load.fill('0')
  await expect(output).toHaveCount(0)
  await tool.getByRole('button', { name: t.calculate, exact: true }).click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.load)
  await expect(load).toBeFocused()
  await expect(load).toHaveAccessibleDescription(`${t.hint} ${t.errors.load}`)
  await load.fill('')
  await load.press('Enter')
  await expect(tool.getByTestId('outputVolts')).toHaveText('6 V')
  expect(JSON.parse(await output.inputValue())).toMatchObject({ loadOhms: null, loadAmps: null, loadWatts: null })
  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  const supply = tool.getByRole('textbox', { name: t.supply, exact: true })
  await expect(supply).toHaveValue('')
  await expect(supply).toBeFocused()
  await expect(upperUnit).toHaveValue('kΩ')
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
})

for (const locale of locales) {
  const { meta, t, workbench } = messages(locale)
  const prefix = locale === 'en' ? '' : `/${locale}`
  test(`${locale}: localized mobile discovery, result, error, help and SEO`, async ({ page }, info) => {
    const pageErrors: string[] = []
    page.on('pageerror', error => pageErrors.push(error.message))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`))
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', meta.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', meta.meta.description)

    const tool = page.locator(`[data-tool="${id}"]`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    const calculate = tool.getByRole('button', { name: t.calculate, exact: true })
    await calculate.click()
    const supply = tool.getByRole('textbox', { name: t.supply, exact: true })
    await expect(tool.getByRole('alert')).toHaveText(t.errors.supply)
    await expect(supply).toHaveAttribute('aria-invalid', 'true')
    await expect(supply).toHaveAttribute('dir', 'ltr')
    if (locale === 'en') {
      await tool.locator('form').screenshot({ path: info.outputPath('en-390-invalid-input.png') })
    }
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    if (locale === 'ar') await supply.fill('١٢٫٠')
    await calculate.click()
    await expect(tool.getByText(t.ready, { exact: true })).toHaveAttribute('role', 'status')
    const output = tool.getByRole('textbox', { name: t.report, exact: true })
    expect(JSON.parse(await output.inputValue())).toMatchObject({ outputVolts: 4, voltageDrop: 2 })
    await expect(output).toHaveAttribute('dir', 'ltr')

    await expect(page.locator('[data-tool-help="introduction"]')).toContainText(meta.introduction)
    await expect(page.locator('[data-tool-help="step"]')).toHaveText(meta.usage)
    for (const control of [t.supply, t.upper, t.lower, t.load, t.calculate,
      workbench.example, workbench.clear, workbench.download, workbench.copy,
    ]) expect(meta.usage.join(' ')).toContain(control)
    const faq = page.getByRole('button', { name: meta.faq[0].question, exact: true })
    await faq.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-tool-help="answer"]').first()).toHaveText(meta.faq[0].answer)
    await expect(page.locator('[data-tool-help="answer"]').first()).toBeVisible()
    expect(await page.locator('body').innerText()).not.toMatch(/voltageDivider\.|tools\.voltage-divider-calculator/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    expect(pageErrors).toEqual([])
    await page.screenshot({ path: info.outputPath(`${locale}-390-light.png`), fullPage: true })
  })
}

test('light and dark layouts fit phone and desktop in LTR and RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const { t, workbench } = messages(locale)
    const prefix = locale === 'en' ? '' : '/ar'
    for (const width of [320, 1440]) {
      for (const theme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: theme })
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`${prefix}${path}`)
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
        const tool = page.locator(`[data-tool="${id}"]`)
        await tool.getByRole('button', { name: workbench.example, exact: true }).click()
        await tool.getByRole('button', { name: t.calculate, exact: true }).click()
        await expect(tool.getByTestId('outputVolts')).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}.png`), fullPage: true })
      }
    }
  }
})
