import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'css-grid-areas-generator'
const route = `/tools/${id}`
const example = 'header header header\nnav main main\nnav main main\nfooter footer .'
const template = '"header header header" "nav main main" "nav main main" "footer footer ."'

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
  const shared = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
  return { text: messages.cssGridAreas, content: messages.tools[id], shared }
}

async function openHome(page: Page, path: string) {
  await page.goto(path)
  const notice = page.getByTestId('new-arrivals')
  await expect(notice).toHaveAttribute('data-phase', 'showing')
  await notice.locator('#new-arrivals-board button').press('Enter')
  await expect(notice).toHaveAttribute('data-phase', 'resting')
}

async function checkPageWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

test('desktop keyboard discovery, rendered areas, CSS export, and saved tools', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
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
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await openHome(page, '/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(routeChunks).toHaveLength(0)

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await expect(search.locator('a[href^="/tools/"]')).toHaveCount(15)
  await search.getByRole('textbox').fill('named areas visual layout')
  await search.locator(`a[href="${route}"]`).press('Enter')
  await expect(page).toHaveURL(new RegExp(`${route}$`))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await expect(sidebar.getByTestId('sidebar-browse-frontend')).toBeVisible()

  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByRole('textbox', { name: text.layout, exact: true })
  const submit = tool.getByRole('button', { name: text.generate, exact: true })
  const output = tool.getByRole('textbox', { name: text.css, exact: true })
  const preview = tool.getByRole('region', { name: text.preview, exact: true })

  await submit.press('Enter')
  await expect(input).toBeFocused()
  await expect(input).toHaveAccessibleDescription(`${text.hint} ${text.errors.empty}`)
  await input.press('Tab')
  await expect(submit).toBeFocused()
  await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
  await expect(input).toHaveValue(example)
  await submit.press('Enter')
  await expect(preview).toBeVisible()
  await expect(tool.getByText('Rows: 4 · Columns: 3', { exact: true })).toBeVisible()
  await expect(preview.locator(':scope > div')).toHaveCSS('grid-template-areas', template)
  const header = (await preview.getByText('header', { exact: true }).boundingBox())!
  const main = (await preview.getByText('main', { exact: true }).boundingBox())!
  const nav = (await preview.getByText('nav', { exact: true }).boundingBox())!
  expect(header.width).toBeGreaterThan(main.width)
  expect(main.width).toBeGreaterThan(nav.width * 2)
  expect(nav.height).toBeGreaterThan(header.height * 2)
  expect(main.x).toBeGreaterThan(nav.x)
  await expect(preview.locator('[aria-hidden="true"]')).toHaveCount(1)
  expect(routeChunks).toHaveLength(1)
  const inputBox = (await input.boundingBox())!
  expect((await output.boundingBox())!.x).toBeGreaterThan(inputBox.x + inputBox.width)

  const css = await output.inputValue()
  const download = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const file = await download
  expect(file.suggestedFilename()).toBe('grid-template-areas.css')
  expect(readFileSync((await file.path())!, 'utf8')).toBe(css)
  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(css)

  const stylesheetPage = await page.context().newPage()
  await stylesheetPage.setContent('<div class="layout-grid"><div class="main">main</div><div class="nav">nav</div></div>')
  await stylesheetPage.addStyleTag({ content: css })
  await expect(stylesheetPage.locator('.layout-grid')).toHaveCSS('grid-template-areas', template)
  await expect(stylesheetPage.locator('.main')).toHaveCSS('grid-area', 'main')
  await expect(stylesheetPage.locator('.nav')).toHaveCSS('grid-area', 'nav')
  await stylesheetPage.close()

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkPageWidth(page)
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
  }

  await input.fill('left right\nleft auto')
  await expect(output).toHaveCount(0)
  await submit.press('Enter')
  await expect(tool.getByRole('alert')).toHaveText(text.errors.name.replace('{line}', '2').replace('{column}', '2'))
  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`mobile ${locale} localized discovery, CSS generation, errors and FAQ`, async ({ page }, info) => {
    const { text, content, shared } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const theme = locale === 'ar' ? 'dark' : 'light'
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme })
    await openHome(page, prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${route}$`))
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(html).toHaveClass(new RegExp(`\\b${theme}\\b`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeAttached()
    await expect(answer).toBeHidden()
    await page.getByRole('button', { name: content.faq[0].question, exact: true }).press('Enter')
    await expect(answer).toBeVisible()

    const tool = page.locator(`[data-tool="${id}"]`)
    const input = tool.getByRole('textbox', { name: text.layout, exact: true })
    const submit = tool.getByRole('button', { name: text.generate, exact: true })
    const output = tool.getByRole('textbox', { name: text.css, exact: true })
    const preview = tool.getByRole('region', { name: text.preview, exact: true })
    await tool.getByRole('button', { name: shared.example, exact: true }).click()
    await expect(input).toHaveValue(example)
    await submit.click()
    await expect(preview.locator(':scope > div')).toHaveCSS('grid-template-areas', template)
    await expect(input).toHaveAttribute('dir', 'ltr')
    await expect(preview).toHaveAttribute('dir', 'ltr')
    await expect(preview.evaluate(element => element.scrollWidth === element.clientWidth)).resolves.toBe(true)
    await expect(output).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveValue(/\.layout-grid > \.main \{ grid-area: main; \}/)
    const inputBox = (await input.boundingBox())!
    expect((await output.boundingBox())!.y).toBeGreaterThan(inputBox.y + inputBox.height)
    await checkPageWidth(page)

    if (locale === 'zh' || locale === 'ar') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }

    await input.fill('header header\nheader content')
    await expect(preview).toHaveCount(0)
    await expect(output).toHaveCount(0)
    await submit.click()
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByRole('alert')).toHaveText(text.errors.rectangle.replace('{name}', '\u2066header\u2069'))
    if (locale === 'ar') {
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true, animations: 'disabled' })
      await input.fill('first b c d e f g h i j k last')
      await submit.click()
      await expect(preview).toBeVisible()
      await expect(preview.evaluate(element => element.scrollWidth > element.clientWidth)).resolves.toBe(true)
      await preview.press('ArrowRight')
      await expect(preview).toBeFocused()
      await expect.poll(() => preview.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
      await checkPageWidth(page)
    }
    await tool.getByRole('button', { name: shared.clear, exact: true }).click()
    await expect(input).toHaveValue('')
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(tool.getByText(text.emptyResult, { exact: true })).toBeVisible()
  })
}
