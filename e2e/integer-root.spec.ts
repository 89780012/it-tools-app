import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'integer-root', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const expected = { value: '123456789012345678901234567890', degree: 3, root: '4979338592', power: '123456788986481564509689970688', remainder: '25864114391544597202', perfect: false }
const errorCases = [
  ['', '2', 'value', 'integer'], ['-8', '3', 'value', 'integer'],
  ['0'.repeat(1001), '2', 'value', 'digits'], [' '.repeat(1201), '2', 'value', 'length'],
  ['8', '', 'degree', 'integer'], ['8', '1', 'degree', 'range'],
  ['8', '101', 'degree', 'range'], ['8', '0'.repeat(101), 'degree', 'length'],
] as const
async function fill(page: Page, value: string, degree: string) {
  await page.locator('#root-value').fill(value)
  await page.locator('#root-degree').fill(degree)
}

test('desktop exact calculation, exports, errors, keyboard and saved discovery', async ({ page }, info) => {
  const t = messages('en').integerRoot, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = page.locator('#root-value')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.value)
  await expect(page.locator('#root-degree')).toHaveAccessibleName(t.degree)
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(input).toBeFocused(); await run.focus(); await page.keyboard.press('Enter')
  const root = tool.getByRole('textbox', { name: t.root, exact: true })
  const remainder = tool.getByRole('textbox', { name: t.remainder, exact: true })
  const json = tool.getByRole('textbox', { name: t.json, exact: true })
  await expect(root).toHaveValue(expected.root); await expect(remainder).toHaveValue(expected.remainder)
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  await expect(tool.getByRole('status').first()).toHaveText(t.notPerfect)
  for (const [field, filename] of [[root, 'integer-root.txt'], [remainder, 'integer-root-remainder.txt'], [json, 'integer-root.json']] as const) {
    const value = await field.inputValue(), controls = field.locator('../..')
    await controls.getByRole('button', { name: w.copy, exact: true }).click()
    await expect(controls.getByRole('status')).toHaveText(w.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await controls.getByRole('button', { name: w.download, exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  for (const [value, degree, resultRoot, resultRemainder] of [['0','100','0','0'], ['1','2','1','0'], ['64','3','4','0'], ['63','3','3','36'], ['65','3','4','1'], ['00081','004','3','0']]) {
    await fill(page, value, degree); await run.click()
    await expect(root).toHaveValue(resultRoot); await expect(remainder).toHaveValue(resultRemainder)
    await expect(tool.getByRole('status').first()).toHaveText(resultRemainder === '0' ? t.perfect : t.notPerfect)
  }
  for (const [value, degree, field, code] of errorCases) {
    await fill(page, value, degree)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[field][code])
    await expect(page.locator(`#root-${field}`)).toBeFocused()
    await expect(page.locator(`#root-${field}`)).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator(`#root-${field}`)).toHaveAttribute('aria-describedby', 'root-hint root-error')
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused()
  await expect(page.locator('#root-degree')).toHaveValue('2')
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(expected.value)
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

for (const locale of locales) test(`${locale}: localized mobile search, results, help, all errors and SEO`, async ({ page }, info) => {
  const m = messages(locale), t = m.integerRoot, w = workbench(locale), meta = m.tools[id], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const prefix = locale === 'en' ? '' : `/${locale}`
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(prefix || '/')
  await page.getByTestId('tool-search').fill(meta.name)
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('html')).toHaveAttribute('lang', locale)
  await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
  await expect(page.getByRole('heading', { name: meta.name, exact: true })).toBeVisible()
  await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
  await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
  const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: t.run, exact: true })
  await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
  expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())).toEqual(expected)
  await expect(tool.getByRole('status').first()).toHaveText(t.notPerfect)
  await tool.locator('summary').focus(); await page.keyboard.press('Enter')
  for (const key of ['mathHelp', 'inputHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
  await fill(page, '16', '2'); await run.click()
  await expect(tool.getByRole('status').first()).toHaveText(t.perfect)
  for (const [value, degree, field, code] of errorCases) {
    await fill(page, value, degree); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[field][code])
    await expect(page.locator(`#root-${field}`)).toBeFocused()
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  expect(await tool.innerText()).not.toMatch(/integerRoot\.|tools\.integer-root|undefined/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(page.locator('#root-value')).toHaveValue(''); await expect(page.locator('#root-degree')).toHaveValue('2')
  await expect(tool.getByRole('alert')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('1000 digit limit, bounded results and keyboard scrolling in both themes, mobile/desktop and RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).integerRoot
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    await fill(page, '9'.repeat(1000), '2')
    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    const root = tool.getByRole('textbox', { name: t.root, exact: true }), json = tool.getByRole('textbox', { name: t.json, exact: true })
    await expect(root).toHaveValue('9'.repeat(500))
    const result = JSON.parse(await json.inputValue())
    expect(BigInt(result.power) + BigInt(result.remainder)).toBe(BigInt('9'.repeat(1000)))
    for (const output of [root, json]) {
      expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(128)
      await expect(output).toHaveAttribute('dir', 'ltr')
    }
    await json.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => json.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => json.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-large.png`), fullPage: true })
  }
})
