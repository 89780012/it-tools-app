import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales } from '../src/i18n/config'

const id = 'csv-column-profiler'
const path = `/tools/${id}`
const origin = 'https://www.toolkitpub.com'
type Dictionary = typeof import('../src/i18n/messages/csv-column-profiler-additions/en.json')
type Workbench = typeof import('../src/i18n/messages/core-additions/en.json')['workbench']
type HelpHeadings = Pick<typeof import('../src/i18n/messages/en.json')['seo'],
  'tool_introduction' | 'frequently_asked_questions'>
type UsageHeading = typeof import('../src/i18n/messages/tool-guides-additions/en.json')['seo']

function messages(locale: string) {
  const { tools, csvProfile } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Dictionary
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as { workbench: Workbench }
  const { seo } = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')) as { seo: HelpHeadings }
  const { seo: usage } = JSON.parse(readFileSync(`src/i18n/messages/tool-guides-additions/${locale}.json`, 'utf8')) as { seo: UsageHeading }
  return { meta: tools[id], t: csvProfile, workbench, seo: { ...seo, ...usage } }
}

test('desktop category, keyboard search, TSV profiling, report export and saved views', async ({ page }, info) => {
  const { t, workbench } = messages('en')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-json-converters')
  await category.click()
  await expect(category.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await expect(category.locator('..').locator('a[href*="/tools/"]').first()).toHaveAttribute('href', '/tools/json-to-csv')
  await sidebar.getByTestId('sidebar-browse-json-converters').click()
  await expect(page.getByTestId('category-json-converters')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  const match = dialog.locator(`a[href="${path}"]`)
  for (const term of ['cardinality', '空值']) {
    await search.fill(term)
    await expect(match).toBeVisible()
  }
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByRole('textbox', { name: t.source })
  const submit = tool.getByRole('button', { name: t.analyze })
  const separator = tool.getByRole('combobox', { name: t.delimiter })
  const column = tool.getByRole('combobox', { name: t.column, exact: true })
  const output = tool.getByRole('textbox', { name: t.report })
  await submit.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(t.errors.required)
  await expect(input).toBeFocused()
  await input.fill('id,region\n001')
  await submit.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(t.errors.shape)
  await expect(input).toHaveAccessibleDescription(new RegExp('same number of cells'))

  await input.fill('id\tregion\n001\tNorth\n002\tNorth\n003\t')
  await separator.selectOption('\t')
  await submit.press('Enter')
  await expect(tool.getByRole('status').first()).toHaveText('3 data records · 2 columns')
  await column.press('End')
  await expect(column).toHaveValue('1')
  await expect(tool.locator('dd')).toHaveText(['2', '1', '1', '1'])
  const table = tool.getByRole('table', { name: t.topValues })
  await expect(table.getByRole('row').nth(1).getByRole('cell')).toHaveText(['"North"', '2'])
  const content = await output.inputValue()
  expect(JSON.parse(content)).toMatchObject({
    delimiter: '\t', rowCount: 3, columns: [
      { name: 'id', topValues: ['001', '002', '003'].map(value => ({ value, count: 1 })) },
      { name: 'region', blank: 1, distinct: 1, repeats: 1, topValues: [{ value: 'North', count: 2 }] },
    ],
  })
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(content)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: workbench.download, exact: true }).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('csv-column-profile.json')
  expect(readFileSync((await file.path())!, 'utf8')).toBe(content)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await page.screenshot({ path: info.outputPath('en-desktop-tsv-report.png'), fullPage: true })

  await separator.selectOption(';')
  await expect(output).toHaveCount(0)
  await input.fill('item;note')
  await submit.click()
  await expect(tool.getByText(t.noValues)).toBeVisible()
  await expect(tool.getByRole('status').first()).toHaveText('0 data records · 2 columns')
  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(separator).toHaveValue(',')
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
  test(`${locale} mobile discovery, localized analysis, errors and FAQ`, async ({ page }, info) => {
    const { meta, t, workbench, seo } = messages(locale)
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
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${origin}${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', meta.meta.title)
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `${origin}${prefix}${path}`)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', meta.meta.description)

    const tool = page.locator(`[data-tool="${id}"]`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    const input = tool.getByRole('textbox', { name: t.source })
    const submit = tool.getByRole('button', { name: t.analyze })
    await expect(input).toHaveAttribute('dir', 'ltr')
    await input.fill('a,b\n"unfinished')
    await submit.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.syntax)
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toBeFocused()
    if (locale === 'en') await tool.locator('form').screenshot({ path: info.outputPath('en-mobile-csv-error.png') })
    await tool.getByRole('button', { name: workbench.example, exact: true }).click()
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'false')
    await submit.click()
    const output = tool.getByRole('textbox', { name: t.report })
    await expect(output).toHaveAttribute('dir', 'ltr')
    const content = await output.inputValue()
    expect(JSON.parse(content)).toMatchObject({
      rowCount: 5, columns: [{ name: 'sku' }, { name: 'region', blank: 1, repeats: 2 }, { name: 'stock' }],
    })
    await tool.getByRole('combobox', { name: t.column, exact: true }).selectOption('1')
    const digits = new Intl.NumberFormat(locale)
    await expect(tool.locator('dt')).toHaveText([t.filled, t.blank, t.distinct, t.repeats])
    await expect(tool.locator('dd')).toHaveText([4, 1, 2, 2].map(value => digits.format(value)))
    await expect(tool.getByRole('table', { name: t.topValues }).getByRole('cell').first()).toHaveText('"North"')
    await expect(output).toHaveValue(content)

    await expect(page.locator('[data-tool-help="introduction-heading"]')).toHaveText(seo.tool_introduction)
    await expect(page.locator('[data-tool-help="introduction"]')).toHaveText(meta.introduction)
    await expect(page.locator('[data-tool-help="usage-heading"]')).toHaveText(seo.tool_usage)
    await expect(page.locator('[data-tool-help="step"]')).toHaveText(meta.usage)
    await expect(page.locator('[data-tool-help="faq-heading"]')).toHaveText(seo.frequently_asked_questions)
    for (const control of [t.source, t.delimiter, t.analyze, t.column, workbench.example, workbench.copy, workbench.download, workbench.clear]) {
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
    expect(await page.locator('body').innerText()).not.toMatch(/csvProfile\.|tools\.csv-column-profiler\./)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    expect(errors).toEqual([])
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-analysis.png`), fullPage: true })
    }
  })
}

test('a delayed tool route announces loading in the active language', async ({ page }) => {
  const { meta, workbench } = messages('ar')
  await page.goto('/ar')
  await page.getByTestId('tool-search').fill(meta.name)
  let releaseChunk!: () => void
  const chunkReady = new Promise<void>(resolve => { releaseChunk = resolve })
  const routeChunk = /\/assets\/page-[\w-]+\.js$/
  await page.route(routeChunk, async route => {
    await chunkReady
    await route.continue()
  })
  const loading = page.getByRole('main').getByRole('status').filter({ hasText: workbench.loadingTool })
  try {
    await Promise.all([
      page.waitForRequest(routeChunk),
      page.getByTestId(`tool-card-${id}`).getByRole('link').click(),
    ])
    await expect(loading).toBeVisible()
  } finally {
    releaseChunk()
  }
  await expect(page.getByRole('heading', { name: meta.name, exact: true, level: 1 })).toBeVisible()
  await expect(loading).toHaveCount(0)
})

test('clipboard paste handles the record limit and reports the next record', async ({ page }) => {
  const { t } = messages('en')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(path)
  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByRole('textbox', { name: t.source })
  const submit = tool.getByRole('button', { name: t.analyze })
  const output = tool.getByRole('textbox', { name: t.report })
  const maxRows = 'sku' + '\n001'.repeat(10_000)
  async function paste(source: string) {
    await page.evaluate(text => navigator.clipboard.writeText(text), source)
    await input.press('Control+a')
    await input.press('Control+v')
    await expect.poll(async () => (await input.inputValue()).length).toBe(source.length)
  }

  await paste(maxRows)
  await submit.click()
  expect(JSON.parse(await output.inputValue())).toMatchObject({
    rowCount: 10_000, columns: [{ repeats: 9_999, topValues: [{ value: '001', count: 10_000 }] }],
  })
  await paste(maxRows + '\n002')
  await submit.click()
  await expect(tool.getByRole('alert')).toHaveText('The table exceeds 10,000 data records or 200 columns.')
  await expect(input).toBeFocused()
  await expect(output).toHaveCount(0)
})

test('long column names and values fit narrow and desktop layouts in LTR and RTL themes', async ({ page }, info) => {
  const name = 'column'.repeat(170)
  const value = 'قيمة'.repeat(350)
  for (const locale of ['en', 'ar']) {
    const { t } = messages(locale)
    for (const width of [320, 1440]) {
      for (const theme of ['light', 'dark'] as const) {
        await page.setViewportSize({ width, height: 900 })
        await page.emulateMedia({ colorScheme: theme })
        await page.goto(`${locale === 'ar' ? '/ar' : ''}${path}`)
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
        const tool = page.locator(`[data-tool="${id}"]`)
        await tool.getByRole('textbox', { name: t.source }).fill(`${name},status\n${value},active`)
        await tool.getByRole('button', { name: t.analyze }).click()
        const cell = tool.getByRole('table', { name: t.topValues }).getByRole('cell').first()
        await expect(cell).toHaveText(`"${value.slice(0, 179)}…`)
        await expect(cell.locator('code')).toHaveAttribute('dir', 'ltr')
        const report = JSON.parse(await tool.getByRole('textbox', { name: t.report }).inputValue())
        expect(report.columns[0]).toMatchObject({ name, topValues: [{ value, count: 1 }] })
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        if (theme === 'dark') {
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
          await page.screenshot({ path: info.outputPath(`${locale}-${width}-dark.png`), fullPage: true })
        }
      }
    }
  }
})
