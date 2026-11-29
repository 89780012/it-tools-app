import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { locales } from '../src/i18n/config'

const id = 'combinations-permutations', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const expected = { n: '52', k: '5', repetition: false, combinations: '2598960', permutations: '311875200' }
const errorCases = [
  ['', '0', 'n', 'integer', 1000000], ['5', '', 'k', 'integer', 1000],
  ['-1', '2', 'n', 'integer', 1000000], ['5', '٢', 'k', 'integer', 1000],
  ['1000001', '2', 'n', 'range', 1000000], ['5', '1001', 'k', 'range', 1000],
  ['0'.repeat(101), '2', 'n', 'length', 1000000], ['5', '0'.repeat(101), 'k', 'length', 1000],
] as const

test('exact counts, both modes, exports, errors, keyboard and discovery', async ({ page }, info) => {
  const t = messages('en').counting, w = workbench('en'), errors: string[] = [], requests: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/')) requests.push(r.url()) })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), n = tool.locator('#counting-n'), k = tool.locator('#counting-k')
  const run = tool.getByRole('button', { name: t.run, exact: true }), repetition = tool.getByRole('checkbox', { name: t.repetition, exact: true })
  await expect(n).toHaveAccessibleName(t.n); await expect(k).toHaveAccessibleName(t.k)
  await tool.getByRole('button', { name: w.example, exact: true }).click()
  await expect(n).toBeFocused(); await page.keyboard.press('Enter')
  const c = tool.getByRole('textbox', { name: t.combinations, exact: true })
  const p = tool.getByRole('textbox', { name: t.permutations, exact: true })
  const report = tool.getByRole('textbox', { name: t.report, exact: true })
  const json = tool.getByRole('textbox', { name: t.json, exact: true })
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  await expect(report).toHaveValue(`${t.n}: 52\n${t.k}: 5\n${t.without}\n\n${t.combinations}: 2598960\n${t.permutations}: 311875200`)
  for (const [field, filename] of [[c, 'combinations.txt'], [p, 'permutations.txt'], [report, 'counting-report.txt'], [json, 'counting.json']] as const) {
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
  await repetition.focus(); await page.keyboard.press('Space')
  await expect(repetition).toBeChecked(); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await run.click(); await expect(c).toHaveValue('3819816'); await expect(p).toHaveValue('380204032')
  for (const [nValue, kValue, field, code, max] of errorCases) {
    await n.fill(nValue); await k.fill(kValue)
    await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{max}', String(max)))
    const input = field === 'n' ? n : k
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', `counting-${field}-hint counting-error`)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  for (const [nv, kv, repeated, cv, pv] of [
    ['0', '0', false, '1', '1'], ['0', '0', true, '1', '1'],
    ['0', '3', true, '0', '0'], ['2', '3', false, '0', '0'], ['2', '3', true, '4', '8'],
    [' 0003 ', '0002', false, '3', '6'], ['0'.repeat(100), '0'.repeat(100), false, '1', '1'],
  ] as const) {
    await n.fill(nv); await k.fill(kv); await repetition.setChecked(repeated); await run.click()
    await expect(c).toHaveValue(cv); await expect(p).toHaveValue(pv)
  }
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(n).toBeFocused(); await expect(n).toHaveValue(''); await expect(k).toHaveValue('')
  await expect(repetition).not.toBeChecked(); await expect(tool.getByRole('alert')).toHaveCount(0)
  await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('2598960')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

test('all 12 languages: mobile search, results, help, errors and SEO', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.counting, w = workbench(locale), meta = m.tools[id]
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.getByRole('heading', { name: meta.name, exact: true })).toBeVisible()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    const tool = page.locator(`[data-tool="${id}"]`), n = tool.locator('#counting-n'), k = tool.locator('#counting-k')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())).toEqual(expected)
    await expect(tool.getByRole('textbox', { name: t.report, exact: true })).toHaveValue(`${t.n}: 52\n${t.k}: 5\n${t.without}\n\n${t.combinations}: 2598960\n${t.permutations}: 311875200`)
    await expect(tool.getByRole('status').first()).toHaveText(t.summary.replace('{n}', '52').replace('{k}', '5').replace('{mode}', t.without))
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['orderHelp', 'formulaHelp', 'boundaryHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    await tool.getByRole('checkbox', { name: t.repetition, exact: true }).check(); await run.click()
    await expect(tool.getByRole('status').first()).toHaveText(t.summary.replace('{n}', '52').replace('{k}', '5').replace('{mode}', t.with))
    for (const [nv, kv, field, code, max] of errorCases) {
      await n.fill(nv); await k.fill(kv); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{max}', String(max)))
      await expect(field === 'n' ? n : k).toBeFocused()
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    expect(await tool.innerText()).not.toMatch(/counting\.|tools\.combinations-permutations|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(n).toHaveValue(''); await expect(k).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('maximum exact results: bounded scrolling in mobile/desktop, RTL and both themes', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).counting
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`)
    await tool.locator('#counting-n').fill('1000000'); await tool.locator('#counting-k').fill('1000')
    for (const repetition of [false, true]) {
      await tool.getByRole('checkbox', { name: t.repetition, exact: true }).setChecked(repetition)
      await tool.getByRole('button', { name: t.run, exact: true }).click()
      const result = JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())
      expect(result).toMatchObject({ n: '1000000', k: '1000', repetition })
      expect(createHash('sha256').update(result.combinations).digest('hex')).toBe(repetition ? '4498b9a053dde3dcd163d41042d610337456c7eb7f9dc2e30a2d249aefd63476' : 'ee117d178c4ad65e84e0a923f54683c11dee29dc56897faf0238b05a5394504a')
      expect(createHash('sha256').update(result.permutations).digest('hex')).toBe(repetition ? 'cf3caf31eed38be55d900ee53f499ed59e066b9e6d0d34511c8a06ac7b39d31f' : 'c725a047fa943b185e82db63add93174fa920b28399f41db09690e4cd1d50732')
    }
    for (const label of [t.combinations, t.permutations, t.report, t.json]) {
      const output = tool.getByRole('textbox', { name: label, exact: true })
      expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
      await output.focus(); await page.keyboard.press('Control+End')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      await output.focus(); await page.keyboard.press('Control+Home')
      await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await tool.getByRole('textbox', { name: t.combinations, exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-maximum.png`), fullPage: true })
  }
})
