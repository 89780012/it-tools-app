import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'vcard-generator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/vcard-generator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function form(page: Page, locale: Locale = 'en') {
  const { tools, vcardGenerator: t } = JSON.parse(
    readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'),
  ) as Messages
  const { workbench } = JSON.parse(
    readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'),
  ) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool, t, workbench, guide: tools[id],
    field: (field: keyof typeof t.fields) => tool.getByRole('textbox', { name: t.fields[field], exact: true }),
    button: (name: string) => tool.getByRole('button', { name, exact: true }),
    output: tool.getByRole('textbox', { name: t.output, exact: true }),
    error: tool.getByRole('alert'),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', intercepted => intercepted.abort())
})

test('generates a contact by keyboard and copies and downloads its UTF-8 vCard', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  const dataRequests: string[] = []
  await expect(f.field('displayName')).toBeEditable()
  page.on('request', request => {
    if (['fetch', 'xhr'].includes(request.resourceType())) dataRequests.push(request.url())
  })
  await f.field('displayName').fill('Renée, 安藤')
  await f.field('givenName').fill('Renée')
  await f.field('familyName').fill('安藤')
  await f.field('email').fill('renee+work@EXAMPLE.COM')
  await f.field('phone').fill('+81 3 4567 8901')
  await f.field('website').fill('https://example.com/contact?lang=ja')
  const long = '連絡先🌿'.repeat(12)
  await f.field('note').fill(`First line\n${long}`)
  await f.field('note').press('Tab')
  await expect(f.button(f.t.generate)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(f.output).toBeVisible()
  await expect(f.tool.getByText(f.t.ready, { exact: true })).toBeAttached()
  await expect(f.output).toHaveValue(/FN:Renée\\, 安藤\nN:安藤;Renée;;;/)

  await f.button(f.workbench.copy).press('Enter')
  await expect(f.tool.getByText(f.workbench.copied, { exact: true })).toBeVisible()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.workbench.download).click()])
  expect(download.suggestedFilename()).toBe('contact.vcf')
  const contents = readFileSync(await download.path(), 'utf8')
  expect(contents.replaceAll('\r\n', '\n')).toBe(clipboard.replaceAll('\r\n', '\n'))
  expect(contents).toMatch(/^BEGIN:VCARD\r\nVERSION:4\.0\r\n/)
  expect(contents).toMatch(/\r\nEND:VCARD\r\n$/)
  expect(contents).toContain('EMAIL:renee+work@example.com\r\n')
  expect(contents).toContain('URL:https://example.com/contact?lang=ja\r\n')
  expect(contents.replaceAll('\r\n ', '')).toContain(`NOTE:First line\\n${long}\r\n`)
  expect(contents).toContain('\r\n ')
  expect(Math.max(...contents.split('\r\n').map(line => Buffer.byteLength(line)))).toBeLessThanOrEqual(75)
  expect(dataRequests).toEqual([])
})

test('focuses invalid fields, removes stale output and recovers with an example or Clear', async ({ page }) => {
  await page.goto(route)
  const f = form(page)
  const generate = f.button(f.t.generate)
  await generate.click()
  await expect(f.error).toHaveText(f.t.errors.required)
  await expect(f.field('displayName')).toBeFocused()
  await expect(f.field('displayName')).toHaveAttribute('aria-invalid', 'true')
  await expect(f.field('displayName')).toHaveAccessibleDescription(f.t.errors.required)

  await f.button(f.workbench.example).click()
  await expect(f.output).toBeVisible()
  await f.field('email').fill('invalid@@example.com')
  await expect(f.output).toHaveCount(0)
  await generate.click()
  await expect(f.field('email')).toBeFocused()
  await expect(f.error).toHaveText(f.t.errors.email)
  await f.field('email').fill('')
  await f.field('phone').fill('no digits')
  await generate.click()
  await expect(f.field('phone')).toBeFocused()
  await expect(f.error).toHaveText(f.t.errors.phone)
  await f.field('phone').fill('')
  await f.field('website').fill('example.com')
  await generate.click()
  await expect(f.field('website')).toBeFocused()
  await expect(f.error).toHaveText(f.t.errors.website)
  await expect(f.button(f.workbench.download)).toHaveCount(0)

  const longNote = '界'.repeat(2001)
  await f.field('website').fill('')
  await f.field('note').fill(longNote)
  await generate.click()
  await expect(f.field('note')).toBeFocused()
  await expect(f.error).toHaveText(f.t.errors.length.replace('{limit}', '2,000'))
  await expect(f.field('note')).toHaveValue(longNote)

  await f.button(f.workbench.clear).press('Enter')
  await expect(f.field('displayName')).toBeFocused()
  for (const field of Object.keys(f.t.fields) as Array<keyof typeof f.t.fields>) {
    await expect(f.field(field)).toHaveValue('')
  }
  await expect(f.error).toHaveCount(0)
  await expect(f.tool.getByRole('status')).toHaveText(f.t.empty)
  await f.field('displayName').fill('Help Desk')
  await generate.click()
  await expect(f.output).toHaveValue('BEGIN:VCARD\nVERSION:4.0\nFN:Help Desk\nEND:VCARD\n')
})

test('finds the tool through localized search, a category, global keyboard search and saved views', async ({ page }) => {
  await page.goto('/zh')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.getByTestId('tool-search').fill('通讯录导入')
  await expect(card.getByRole('link', { name: 'vCard 联系人生成器' })).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const generators = sidebar.getByTestId('sidebar-category-generators')
  await generators.click()
  await expect(generators.locator('..').locator('a[href*="/tools/"]')).toHaveCount(4)
  await sidebar.getByTestId('sidebar-browse-generators').click()
  await expect(page.getByTestId('category-generators')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.getByRole('textbox').fill('address book import')
  await page.keyboard.press('ArrowDown')
  await expect(search.getByRole('link', { name: /vCard Generator/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  const favorite = page.getByTestId('tool-page-favorite')
  await favorite.click()
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(card).toBeVisible()
  await page.getByTestId('view-recent').click()
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
})

test('localizes labels, validation, previews and help in twelve languages with narrow RTL', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  for (const locale of locales) {
    await page.setViewportSize({ width: locale === 'ar' ? 320 : 390, height: 844 })
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${route}`)
    const f = form(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name })).toBeVisible()
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', f.guide.meta.title)
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute('content', f.guide.meta.description)

    await f.button(f.t.generate).click()
    await expect(f.error).toHaveText(f.t.errors.required)
    await f.button(f.workbench.example).click()
    for (const field of Object.keys(f.t.fields) as Array<keyof typeof f.t.fields>) {
      await expect(f.field(field)).not.toHaveValue('')
    }
    await expect(f.field('displayName')).toHaveValue(f.t.example.displayName)
    await expect(f.field('displayName')).toHaveAttribute('dir', 'auto')
    await expect(f.field('website')).toHaveAttribute('dir', 'ltr')
    await expect(f.output).toHaveAttribute('dir', 'ltr')
    expect(await f.output.inputValue()).toContain(`FN:${f.t.example.displayName}\n`)
    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[2]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    const answer = page.getByText(faq.answer, { exact: true })
    await expect.poll(() => answer.evaluate(element => {
      const panel = element.closest('[data-slot="collapsible-content"]')!
      return element.getBoundingClientRect().bottom <= panel.getBoundingClientRect().bottom + 1
    })).toBe(true)
    await answer.scrollIntoViewIfNeeded()
    await expect(answer).toBeInViewport({ ratio: 1 })
    await expect(f.tool).not.toContainText(/vcardGenerator\.|tools\.vcard-generator\.|workbench\./)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
    }
  }
  expect(errors).toEqual([])
})

test('keeps the contact form and preview usable in both themes on desktop and mobile', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(route)
  const f = form(page)
  await f.button(f.workbench.example).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      const form = (await f.tool.locator('form').boundingBox())!
      const output = (await f.output.boundingBox())!
      if (width === 390) {
        expect(output.x).toBeCloseTo(form.x, 0)
        expect(output.y).toBeGreaterThan(form.y + form.height)
      } else {
        expect(output.x).toBeGreaterThan(form.x + form.width)
        const first = (await f.field('givenName').boundingBox())!
        const last = (await f.field('familyName').boundingBox())!
        expect(last.y).toBeCloseTo(first.y, 0)
        expect(last.x).toBeGreaterThan(first.x)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true })
    }
  }
})
