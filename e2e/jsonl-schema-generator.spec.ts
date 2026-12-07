import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'jsonl-schema-generator'
const route = '/tools/' + id

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync('src/i18n/messages/' + id + '-additions/' + locale + '.json', 'utf8'))
  const shared = JSON.parse(readFileSync('src/i18n/messages/core-additions/' + locale + '.json', 'utf8')).workbench
  return { text: messages.jsonlSchemaGenerator, content: messages.tools[id], shared }
}

async function checkWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width + 1,
  )
}

test('desktop category and keyboard search, schema options, downloads and saved views', async ({ page, request }, info) => {
  const { text, shared } = messagesFor('en')
  const pageErrors: string[] = []
  const apiRequests: string[] = []
  const routeChunks: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/')) apiRequests.push(path)
    if (/^\/assets\/page-[\w-]+\.js$/.test(path)) routeChunks.push(path)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto('/')
  for (const file of ['og-image.png', 'og-image-small.png']) {
    const response = await request.get('/' + file)
    expect(response.ok()).toBe(true)
    expect(response.headers()['content-type']).toContain('image/png')
  }
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await sidebar.getByTestId('sidebar-browse-json-tools').click()
  await expect(page.getByTestId('category-json-tools')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId('tool-card-' + id)
  await expect(card).toBeVisible()
  await page.getByTestId('favorite-' + id).click()
  expect(routeChunks).toEqual([])

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('ndjson to json schema')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator('a[href="' + route + '"]')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(route + '$'))

  const tool = page.locator('[data-tool="' + id + '"]')
  const input = tool.getByRole('textbox', { name: text.sample, exact: true })
  const output = tool.getByRole('textbox', { name: text.schema, exact: true })
  const checkbox = tool.getByRole('checkbox', { name: text.requireCommon })
  const generate = tool.getByRole('button', { name: text.generate })
  const example = tool.getByRole('button', { name: shared.example })
  await expect(output).toHaveCount(0)
  await example.press('Enter')
  await expect(input).toBeFocused()
  await expect(output).toHaveValue(/"required"/)
  expect(routeChunks.length).toBeGreaterThan(0)
  expect((await output.boundingBox())!.x).toBeGreaterThan((await input.boundingBox())!.x)

  await input.press('Tab')
  await expect(checkbox).toBeFocused()
  await checkbox.press('Space')
  await expect(checkbox).not.toBeChecked()
  await expect(output).toHaveCount(0)
  await checkbox.press('Tab')
  await expect(generate).toBeFocused()
  await generate.press('Enter')
  const schema = JSON.parse(await output.inputValue())
  expect(schema).not.toHaveProperty('required')
  expect(schema.properties).toHaveProperty('note')
  expect(schema.properties.total).toEqual({ type: 'number' })

  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await output.inputValue())
  const pendingDownload = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const download = await pendingDownload
  expect(download.suggestedFilename()).toBe('schema.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(await output.inputValue())

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp('\\b' + theme.toLowerCase() + '\\b'))
    await checkWidth(page)
    await page.screenshot({ path: info.outputPath('desktop-' + theme.toLowerCase() + '.png'), fullPage: true, animations: 'disabled' })
  }

  await tool.getByRole('button', { name: shared.clear, exact: true }).press('Enter')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await expect(checkbox).toBeChecked()
  await expect(output).toHaveCount(0)
  await generate.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.empty)

  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId('view-' + view).click()
    await expect(card).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('view-' + view)).toHaveAttribute('aria-pressed', 'true')
    await expect(card).toBeVisible()
  }
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(card.locator('a[href="/zh' + route + '"]')).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(locale + ' mobile search, schema generation, error recovery and FAQ', async ({ page }, info) => {
    const { text, content, shared } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    const link = page.getByTestId('tool-card-' + id).locator('a[href="' + prefix + route + '"]')
    await expect(link).toHaveText(content.name)
    await link.press('Enter')
    await expect(page).toHaveURL(new RegExp(prefix + route + '$'))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website')
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og-image\.png$/)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /\/og-image\.png$/)

    const tool = page.locator('[data-tool="' + id + '"]')
    const input = tool.getByRole('textbox', { name: text.sample, exact: true })
    const output = tool.getByRole('textbox', { name: text.schema, exact: true })
    const generate = tool.getByRole('button', { name: text.generate, exact: true })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await expect(input).toBeFocused()
    await expect(input).toHaveValue(/"id":101/)
    await expect(output).toHaveValue(/"required"/)
    expect(JSON.parse(await output.inputValue()).required).toEqual(['id', 'total'])
    await expect(tool.getByText(text.ready.replace('{count}', '3'), { exact: true })).toBeVisible()
    await expect(input).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveAttribute('dir', 'ltr')
    expect((await output.boundingBox())!.y).toBeGreaterThan((await input.boundingBox())!.y)
    await checkWidth(page)
    if (rtl || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(locale + '-mobile-success.png'), fullPage: true, animations: 'disabled' })
    }

    await input.fill('{"id":1}\n\n  {"id":1,"id":1}')
    await expect(output).toHaveCount(0)
    await generate.press('Enter')
    const expectedError = text.errors.duplicate.replace('{line}', '3').replace('{column}', '11')
    await expect(tool.getByRole('alert')).toHaveText(expectedError)
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAccessibleDescription(new RegExp(expectedError.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    await expect(input).toBeFocused()
    expect(await page.getByRole('main').innerText()).not.toMatch(/jsonlSchemaGenerator\.|tools\.jsonl-schema-generator\.|workbench\.|seo\./)

    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    if (rtl) await page.screenshot({ path: info.outputPath('ar-mobile-error-faq.png'), fullPage: true, animations: 'disabled' })

    await input.fill(rtl ? '{"الطلب": null}\n{"الطلب": true}' : 'true\nnull')
    await generate.press('Enter')
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(output).toHaveValue(rtl ? /"الطلب"/ : /"anyOf"/)
    await checkWidth(page)
  })
}
