import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'cors-response-checker'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/cors-response-checker-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, corsResponseChecker: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const textbox = (name: string) => tool.getByRole('textbox', { name, exact: true })
  return {
    tool, t, w, guide: tools[id], button,
    origin: textbox(t.origin), response: textbox(t.response), method: textbox(t.method),
    headers: textbox(t.requestHeaders), credentials: tool.getByRole('checkbox', { name: t.credentials }),
    type: tool.getByRole('combobox', { name: t.type }),
    check: button(t.check), error: tool.getByRole('alert'), status: tool.getByRole('status').first(),
    rows: tool.getByRole('list', { name: t.checksLabel }).getByRole('listitem'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('checks preflight and actual responses by keyboard, exports outcomes and clears the form', async ({ page }) => {
  await page.goto(route, { waitUntil: 'networkidle' })
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await expect(f.origin).toBeFocused()
  await expect(f.type).toHaveValue('preflight')
  await expect(f.credentials).toBeChecked()
  for (const control of [f.type, f.credentials, f.method, f.headers, f.response, f.check]) {
    await page.keyboard.press('Tab')
    await expect(control).toBeFocused()
  }
  await page.keyboard.press('Enter')
  await expect(f.status).toHaveText(f.t.success)
  await expect(f.rows).toHaveCount(5)
  await expect(f.rows.nth(3)).toContainText(f.t.checks.methodAllowed)
  await f.response.fill((await f.response.inputValue()).replace('Authorization, Content-Type', '*'))
  await expect(f.rows).toHaveCount(0)
  await f.check.press('Enter')
  await expect(f.status).toHaveText(f.t.failure)
  await expect(f.rows.last()).toContainText(f.t.checks.headersDenied)
  await expect(f.rows.last()).toContainText('authorization, content-type')

  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.w.copied, { exact: true })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.parse(copied)).toMatchObject({
    origin: 'https://app.example', type: 'preflight', passed: false, credentials: true, status: 204,
    preflight: { method: 'PATCH', requestHeaders: ['authorization', 'content-type'] },
  })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('cors-report.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(copied)
  await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', {
    value: async () => { throw new DOMException('Clipboard unavailable', 'NotAllowedError') },
  }))
  await f.button(f.w.copy).press('Enter')
  await expect(f.tool.getByText(f.t.copyError, { exact: true })).toBeVisible()

  await f.type.selectOption('actual')
  await expect(f.method).toHaveCount(0)
  await expect(f.headers).toHaveCount(0)
  await f.credentials.uncheck()
  await f.response.fill('HTTP/2 500\nAccess-Control-Allow-Origin: *')
  await f.check.press('Enter')
  await expect(f.status).toHaveText(f.t.success)
  await expect(f.rows).toHaveCount(1)
  await f.response.fill('HTTP/2 200\nInvalid header')
  await f.check.press('Enter')
  await expect(f.error).toHaveText(/Line 2: Expected Name/)
  await expect(f.response).toBeFocused()
  await expect(f.button(f.w.download)).toHaveCount(0)
  await f.button(f.w.clear).press('Enter')
  await expect(f.origin).toBeFocused()
  await expect(f.origin).toHaveValue('')
  await expect(f.response).toHaveValue('')
  await expect(f.credentials).not.toBeChecked()
  await expect(f.error).toHaveCount(0)
  await expect(f.status).toHaveText(f.t.waiting)
  await f.type.selectOption('preflight')
  await expect(f.method).toHaveValue('')
  await expect(f.headers).toHaveValue('')
})

test('finds the checker by Chinese catalog search, category, keyboard search and personal views', async ({ page }) => {
  const card = page.getByTestId(`tool-card-${id}`)
  const search = page.getByTestId('tool-search')
  await page.goto('/zh')
  await expect(search).toBeEditable()
  await search.fill('跨域错误')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  await expect(search).toBeEditable()
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const api = sidebar.getByTestId('sidebar-category-api')
  await api.click()
  await expect(api.locator('..').locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page.getByTestId('category-api')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('cors preflight')
  const match = dialog.locator(`a[href="${route}"]`)
  await expect(match).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.locator('main a[href="/tools/http-header-parser"]')).toBeVisible()

  await page.getByTestId('tool-page-favorite').press('Enter')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('view-recent').click()
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
})

test('renders all 12 languages and checks a preflight on mobile, with localized errors and FAQ', async ({ page }, info) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' || locale === 'de' ? 320 : 390, height: 844 })
    const path = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(path, { waitUntil: 'networkidle' })
    const f = controls(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${path}`)
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()
    await f.check.click()
    await expect(f.error).toHaveText(f.t.errors.origin)
    await expect(f.origin).toBeFocused()
    await expect(f.origin).toHaveAttribute('aria-invalid', 'true')
    await f.button(f.w.example).click()
    const response = await f.response.inputValue()
    expect(await f.response.evaluate(input => input.scrollHeight <= input.clientHeight), `Example fits in ${locale}`).toBe(true)
    expect(await f.headers.evaluate(input => input.scrollWidth <= input.clientWidth && input.scrollHeight <= input.clientHeight),
      `Requested header names fit in ${locale}`).toBe(true)
    await f.response.fill(response.slice(response.indexOf('\n') + 1))
    await f.check.click()
    await expect(f.error).toHaveText(f.t.errors.statusLine)
    await expect(f.response).toBeFocused()
    await expect(f.response).toHaveAttribute('aria-describedby', `${id}-response-hint ${id}-error`)
    await f.response.fill(response.replace('Authorization, Content-Type', 'Content-Type'))
    await f.check.click()
    await expect(f.status).toHaveText(f.t.failure)
    await expect(f.rows.last()).toContainText(f.t.checks.headersDenied)
    await expect(f.rows.last().getByText('authorization', { exact: true })).toBeVisible()
    await f.response.fill(response)
    await f.check.click()
    await expect(f.status).toHaveText(f.t.success)
    await expect(f.error).toHaveCount(0)
    for (const control of [f.origin, f.method, f.headers, f.response]) await expect(control).toHaveCSS('direction', 'ltr')

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[1]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/corsResponseChecker\.|tools\.cors-response-checker\.|workbench\.|httpHeaders\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'ar' || locale === 'de' || locale === 'zh') {
      const cat = (await page.getByTestId('new-arrivals').locator('.notice-cat-button').boundingBox())!
      for (const control of [f.origin, f.type, f.method, f.headers, f.response, f.check, f.button(f.w.download)]) {
        const box = (await control.boundingBox())!
        expect(box.x + box.width).toBeLessThanOrEqual(cat.x)
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(pageErrors).toEqual([])
})

test('fits phone and desktop with both color themes', async ({ page }, info) => {
  await page.goto(route, { waitUntil: 'networkidle' })
  const f = controls(page)
  await f.button(f.w.example).click()
  await f.check.click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.status).toHaveText(f.t.success)
      const origin = (await f.origin.boundingBox())!
      const result = (await f.status.boundingBox())!
      if (width === 390) expect(result.y).toBeGreaterThan(origin.y + origin.height)
      else expect(result.x).toBeGreaterThan(origin.x + origin.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
