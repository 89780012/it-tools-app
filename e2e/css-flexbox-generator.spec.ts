import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'css-flexbox-generator'
const route = '/tools/' + id

function messagesFor(locale: Locale) {
  const messages = JSON.parse(readFileSync('src/i18n/messages/' + id + '-additions/' + locale + '.json', 'utf8'))
  const shared = JSON.parse(readFileSync('src/i18n/messages/core-additions/' + locale + '.json', 'utf8')).workbench
  return { text: messages.cssFlexboxGenerator, content: messages.tools[id], shared }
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

test('desktop keyboard discovery, live wrapping, native CSS export and saved tools', async ({ page }, info) => {
  const { text, shared } = messagesFor('en')
  const errors: string[] = []
  const apiRequests: string[] = []
  const routeChunks: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/')) apiRequests.push(path)
    if (/^\/assets\/page-[\w-]+\.js$/.test(path)) routeChunks.push(path)
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await openHome(page, '/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId('favorite-' + id).click()
  expect(routeChunks).toHaveLength(0)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('a[href^="/tools/"]')).toHaveCount(15)
  await dialog.getByRole('textbox').fill('flex box playground')
  await dialog.locator('a[href="' + route + '"]').press('Enter')
  await expect(page).toHaveURL(new RegExp(route + '$'))
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(sidebar.getByTestId('sidebar-browse-frontend')).toBeVisible()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)

  const tool = page.locator('[data-tool="' + id + '"]')
  const direction = tool.getByRole('combobox', { name: text.direction, exact: true })
  const wrap = tool.getByRole('combobox', { name: text.wrap, exact: true })
  const gap = tool.getByRole('textbox', { name: text.gap, exact: true })
  const basis = tool.getByRole('textbox', { name: text.basis, exact: true })
  const itemCount = tool.getByRole('textbox', { name: text.items, exact: true })
  const grow = tool.getByRole('checkbox', { name: text.grow, exact: true })
  const preview = tool.getByRole('region', { name: text.preview, exact: true })
  const items = preview.locator(':scope > div')
  const css = tool.getByRole('textbox', { name: text.css, exact: true })
  await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
  await expect(gap).toBeFocused()
  await gap.press('Tab')
  await expect(basis).toBeFocused()
  await basis.press('Tab')
  await expect(itemCount).toBeFocused()
  await itemCount.press('Tab')
  await expect(grow).toBeFocused()
  await expect(preview).toHaveCSS('justify-content', 'space-between')
  await expect(items).toHaveCount(7)
  await expect(preview).toHaveAccessibleDescription(text.previewHint)
  expect(routeChunks).toHaveLength(1)
  const settingsBox = (await direction.boundingBox())!
  expect((await preview.boundingBox())!.x).toBeGreaterThan(settingsBox.x + settingsBox.width)

  await itemCount.fill('12')
  await expect(items).toHaveCount(12)
  expect((await items.last().boundingBox())!.y).toBeGreaterThan((await items.first().boundingBox())!.y)
  await wrap.selectOption('nowrap')
  expect((await items.last().boundingBox())!.y).toBe((await items.first().boundingBox())!.y)
  await itemCount.fill('3')
  const originalWidth = (await items.first().boundingBox())!.width
  await grow.press('Space')
  await expect(grow).toBeChecked()
  expect((await items.first().boundingBox())!.width).toBeGreaterThan(originalWidth)
  await direction.selectOption('column-reverse')
  await wrap.selectOption('wrap')
  expect((await items.first().boundingBox())!.y).toBeGreaterThan((await items.nth(1).boundingBox())!.y)

  const download = page.waitForEvent('download')
  await tool.getByRole('button', { name: shared.download, exact: true }).press('Enter')
  const file = await download
  expect(file.suggestedFilename()).toBe('flexbox.css')
  const stylesheet = readFileSync((await file.path())!, 'utf8')
  expect(stylesheet).toBe(await css.inputValue())
  await tool.getByRole('button', { name: shared.copy, exact: true }).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(stylesheet)
  const parsed = await page.evaluate(source => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(source)
    const [parent, child] = Array.from(sheet.cssRules) as CSSStyleRule[]
    return {
      display: parent.style.display, flexDirection: parent.style.flexDirection, gap: parent.style.gap,
      justify: parent.style.justifyContent, flex: child.style.flex,
    }
  }, stylesheet)
  expect(parsed).toEqual({ display: 'flex', flexDirection: 'column-reverse', gap: '12px', justify: 'space-between', flex: '1 1 80px' })

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp('\\b' + theme.toLowerCase() + '\\b'))
    await checkPageWidth(page)
    await page.screenshot({ path: info.outputPath('desktop-' + theme.toLowerCase() + '.png'), fullPage: true, animations: 'disabled' })
  }

  await tool.getByRole('button', { name: shared.clear, exact: true }).press('Enter')
  await expect(gap).toBeFocused()
  await expect(gap).toHaveValue('')
  await expect(itemCount).toHaveValue('')
  await expect(direction).toHaveValue('row')
  await expect(grow).not.toBeChecked()
  await expect(css).toHaveCount(0)
  await expect(tool.getByRole('status')).toHaveText(text.empty)

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId('view-' + view).click()
    await expect(page.getByTestId('tool-card-' + id)).toBeVisible()
    await page.reload()
    await page.getByTestId('view-' + view).click()
    await expect(page.getByTestId('tool-card-' + id)).toBeVisible()
  }
  expect(errors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(locale + ' mobile discovery, translated validation and keyboard FAQ', async ({ page }, info) => {
    const { text, content, shared } = messagesFor(locale)
    const prefix = locale === 'en' ? '' : '/' + locale
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await openHome(page, prefix || '/')
    await page.getByTestId('tool-search').fill(content.name)
    const link = page.getByTestId('tool-card-' + id).locator('a[href="' + prefix + route + '"]')
    await expect(link).toHaveText(content.name)
    await link.press('Enter')
    await expect(page).toHaveURL(new RegExp(prefix + route + '$'))
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)

    const tool = page.locator('[data-tool="' + id + '"]')
    const gap = tool.getByRole('textbox', { name: text.gap, exact: true })
    const preview = tool.getByRole('region', { name: text.preview, exact: true })
    const items = preview.locator(':scope > div')
    const wrap = tool.getByRole('combobox', { name: text.wrap, exact: true })
    const css = tool.getByRole('textbox', { name: text.css, exact: true })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await tool.getByRole('button', { name: shared.example, exact: true }).press('Enter')
    await expect(items).toHaveCount(7)
    await expect(gap).toHaveValue('12')
    await expect(preview).toHaveCSS('direction', rtl ? 'rtl' : 'ltr')
    await expect(css).toHaveAttribute('dir', 'ltr')
    await expect(wrap).toHaveValue('wrap')
    const inputBox = (await gap.boundingBox())!
    expect((await preview.boundingBox())!.y).toBeGreaterThan(inputBox.y + inputBox.height)
    if (locale === 'zh') {
      expect(await preview.evaluate(region => region.getBoundingClientRect().top + scrollY)).toBeLessThan(950)
    }
    if (rtl) {
      expect((await items.first().boundingBox())!.x).toBeGreaterThan((await items.nth(1).boundingBox())!.x)
      await gap.fill('١٢')
      await expect(preview).toHaveCSS('gap', '12px')
    }
    await checkPageWidth(page)
    if (rtl || locale === 'zh') {
      await page.screenshot({ path: info.outputPath(locale + '-mobile-success.png'), fullPage: true, animations: 'disabled' })
    }

    await gap.fill('65')
    const number = new Intl.NumberFormat(locale)
    const translateRange = (value: string) => value.replace('{min}', number.format(0)).replace('{max}', number.format(64))
    const error = translateRange(text.invalid)
    await expect(tool.getByRole('alert')).toHaveText(error)
    await expect(gap).toBeFocused()
    await expect(gap).toHaveAttribute('aria-invalid', 'true')
    await expect(gap).toHaveAccessibleDescription(translateRange(text.range) + ' ' + error)
    await expect(preview).toHaveCount(0)
    await expect(css).toHaveCount(0)
    expect(await page.getByRole('main').innerText()).not.toMatch(/cssFlexboxGenerator\.|tools\.css-flexbox-generator\.|workbench\.|seo\./)
    const question = page.getByRole('button', { name: content.faq[0].question, exact: true })
    const answer = page.getByText(content.faq[0].answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(answer).toBeVisible()
    if (rtl) {
      await page.screenshot({ path: info.outputPath('ar-mobile-error-and-faq.png'), fullPage: true, animations: 'disabled' })
    }
    await gap.fill('0')
    await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(preview).toHaveCSS('gap', '0px')
    await expect(css).toHaveValue(/gap: 0px;/)
    await checkPageWidth(page)
  })
}
