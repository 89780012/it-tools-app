import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'csv-unpivot'
const path = `/tools/${id}`
const exampleOutput = 'sku,attribute,value\n001,2026-01,12\n001,2026-02,9\n002,2026-01,7\n002,2026-02,""\n003,2026-01,0\n003,2026-02,15'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.csvUnpivot, content: messages.tools[id], shared }
}

async function dismissNoticeboard(page: Page) {
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

async function checkWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

test('desktop keyboard workflow, semicolon CSV download and directory shortcuts', async ({ page }, info) => {
  const { text } = messagesFor('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  const routeChunks: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) routeChunks.push(pathname)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await dismissNoticeboard(page)
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(routeChunks).toHaveLength(0)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('CSV wide to long')
  await dialog.locator(`a[href="${path}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  expect(routeChunks).toHaveLength(1)

  const tool = page.locator(`[data-tool="${id}"]`)
  const source = tool.getByRole('textbox', { name: text.source, exact: true })
  const read = tool.getByRole('button', { name: text.read, exact: true })
  const convert = tool.getByRole('button', { name: text.convert, exact: true })
  const preview = tool.getByRole('textbox', { name: text.preview, exact: true })
  const alert = tool.getByRole('alert')
  await read.press('Enter')
  await expect(alert).toHaveText(text.errors.empty)
  await expect(source).toBeFocused()

  await source.fill('id;week1;week2\n001;"hello;world";\n002;0;"line one\nline two"')
  await tool.getByRole('combobox', { name: text.delimiter, exact: true }).selectOption(';')
  await read.press('Enter')
  await convert.press('Enter')
  await expect(alert).toHaveText(text.errors.selection)
  await expect(tool.getByRole('checkbox', { name: 'id', exact: true })).toBeFocused()
  const week1 = tool.getByRole('checkbox', { name: 'week1', exact: true })
  const week2 = tool.getByRole('checkbox', { name: 'week2', exact: true })
  await week2.press('Space')
  await week1.press('Space')
  await expect(week1).toBeChecked()
  await expect(week2).toBeChecked()

  const attribute = tool.getByRole('textbox', { name: text.attribute, exact: true })
  await attribute.fill('id')
  await convert.press('Enter')
  await expect(attribute).toBeFocused()
  await expect(attribute).toHaveAccessibleDescription(text.errors.names)
  await expect(preview).toHaveCount(0)
  await attribute.fill('period')
  await attribute.press('Enter')
  const expectedRows = ['id;period;value', '001;week1;"hello;world"', '001;week2;""', '002;week1;0', '002;week2;"line one\nline two"']
  await expect(preview).toHaveValue(expectedRows.join('\n'))
  expect((await preview.boundingBox())!.x).toBeGreaterThan((await source.boundingBox())!.x)

  const download = tool.getByRole('button', { name: text.download, exact: true })
  const pending = page.waitForEvent('download')
  await download.press('Enter')
  const saved = await pending
  expect(saved.suggestedFilename()).toBe('unpivoted.csv')
  expect(readFileSync((await saved.path())!, 'utf8')).toBe(expectedRows.join('\r\n'))

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  const dataRows = Array.from({ length: 21 }, (_, index) => `id${index};${index}`)
  await source.fill(`id;week\n${dataRows.join('\n')}`)
  await expect(download).toHaveCount(0)
  await expect(convert).toHaveCount(0)
  await read.click()
  await tool.getByRole('checkbox', { name: 'week', exact: true }).check()
  await convert.click()
  await expect(preview).not.toHaveValue(/id20/)
  await expect(preview).toHaveAccessibleDescription(text.previewLimit)
  const pendingFull = page.waitForEvent('download')
  await download.click()
  const full = await pendingFull
  const fullRows = Array.from({ length: 21 }, (_, index) => `id${index};week;${index}`)
  expect(readFileSync((await full.path())!, 'utf8')).toBe(['id;period;value', ...fullRows].join('\r\n'))

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} mobile discovery, conversion, error and FAQ`, async ({ page }, info) => {
    const prefix = locale === 'en' ? '' : `/${locale}`
    const { text, content, shared } = messagesFor(locale)
    const theme = locale === 'ar' || locale === 'hi' ? 'dark' : 'light'
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await dismissNoticeboard(page)
    if (locale === 'en' || locale === 'ar') {
      const scripts = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter((resource): resource is PerformanceResourceTiming => resource instanceof PerformanceResourceTiming)
        .filter(resource => new URL(resource.name).pathname.startsWith('/assets/') && resource.name.endsWith('.js'))
        .map(resource => ({ name: new URL(resource.name).pathname, encodedBytes: resource.encodedBodySize })))
      await info.attach(`${locale}-homepage-scripts`, { body: JSON.stringify(scripts), contentType: 'application/json' })
    }
    await page.getByTestId('tool-search').fill(content.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await page.getByRole('button', { name: content.faq[0].question, exact: true }).press('Enter')
    await expect(answer).toBeVisible()

    const tool = page.locator(`[data-tool="${id}"]`)
    const source = tool.getByRole('textbox', { name: text.source, exact: true })
    const preview = tool.getByRole('textbox', { name: text.preview, exact: true })
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await expect(tool.getByRole('group', { name: text.select, exact: true })).toBeVisible()
    await tool.getByRole('button', { name: text.convert, exact: true }).click()
    await expect(preview).toHaveValue(exampleOutput)
    await expect(source).toHaveAttribute('dir', 'ltr')
    await expect(preview).toHaveAttribute('dir', 'ltr')
    await expect(tool.getByText(text.summary.replace('{rows}', '6'), { exact: true })).toBeVisible()
    const sourceBox = (await source.boundingBox())!
    expect((await preview.boundingBox())!.y).toBeGreaterThan(sourceBox.y + sourceBox.height)
    await checkWidth(page)
    if (locale === 'ar' || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true, animations: 'disabled' })
    }

    await source.fill('id,period\n001,"open')
    await tool.getByRole('button', { name: text.read, exact: true }).click()
    await expect(tool.getByRole('alert')).toHaveText(text.errors.invalid)
    await expect(source).toBeFocused()
    await expect(source).toHaveAttribute('aria-invalid', 'true')
    await expect(source).toHaveAccessibleDescription(`${text.hint} ${text.errors.invalid}`)
    await expect(preview).toHaveCount(0)
    await expect(tool.getByRole('button', { name: text.download, exact: true })).toHaveCount(0)
    await checkWidth(page)
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
    }
    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    await expect(source).toHaveValue('')
    await expect(tool.getByRole('alert')).toHaveCount(0)
  })
}
