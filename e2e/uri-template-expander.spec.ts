import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'

const id = 'uri-template-expander'
const route = `/tools/${id}`
const exampleUri = '/repos/demo/web%20tools/issues?state=open&labels=bug&labels=needs%20review&page=2#new'
type Messages = typeof import('../src/i18n/messages/uri-template-expander-additions/en.json')
type CoreMessages = typeof import('../src/i18n/messages/core-additions/en.json')

function labels(locale: Locale) {
  const { tools, uriTemplate } = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Messages
  const { workbench } = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as CoreMessages
  return { guide: tools[id], t: uriTemplate, workbench }
}

function controls(page: Page, locale: Locale) {
  const { t, workbench } = labels(locale)
  const tool = page.locator(`[data-tool="${id}"]`)
  return {
    tool,
    template: tool.getByRole('textbox', { name: t.template, exact: true }),
    variables: tool.getByRole('textbox', { name: t.variables, exact: true }),
    output: tool.getByRole('textbox', { name: t.output, exact: true }),
    expand: tool.getByRole('button', { name: t.expand, exact: true }),
    example: tool.getByRole('button', { name: workbench.example, exact: true }),
    clear: tool.getByRole('button', { name: workbench.clear, exact: true }),
  }
}

async function openFaq(page: Page, locale: Locale) {
  const item = labels(locale).guide.faq[1]
  const question = page.getByRole('button', { name: item.question, exact: true })
  const answer = page.getByText(item.answer, { exact: true })
  await expect(question).toHaveAttribute('aria-expanded', 'false')
  await expect(answer).toBeHidden()
  await question.press('Enter')
  await expect(question).toHaveAttribute('aria-expanded', 'true')
  await expect(answer).toBeVisible()
  await expect.poll(() => answer.evaluate(element => {
    const content = element.closest<HTMLElement>('[data-slot="collapsible-content"]')!
    return content.clientHeight >= content.scrollHeight - 1
  })).toBe(true)
}

test('desktop category, keyboard search, expansion, exports and saved views', async ({ page }, info) => {
  const { guide, t, workbench } = labels('en')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')

  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-api')
  await category.click()
  const preview = category.locator('..').locator('a[href*="/tools/"]')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/curl-converter')
  await sidebar.getByTestId('sidebar-browse-api').click()
  await expect(page.getByTestId('category-api')).toHaveAttribute('aria-pressed', 'true')
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link', { name: guide.name, exact: true })).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('textbox')
  const match = dialog.getByRole('link', { name: new RegExp(guide.name) })
  await search.fill('RFC 6570')
  await expect(match).toHaveAttribute('href', route)
  await search.fill('URI 模板展开')
  await search.press('ArrowDown')
  await expect(match).toBeFocused()
  await match.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)

  const { tool, template, variables, output, expand, example, clear } = controls(page, 'en')
  await expand.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.templateRequired)
  await expect(template).toBeFocused()
  await example.click()
  await expect(template).toBeFocused()
  await template.press('Tab')
  await expect(variables).toBeFocused()
  await variables.press('Tab')
  await expect(expand).toBeFocused()
  await expand.press('Enter')
  await expect(output).toHaveValue(exampleUri)
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exampleUri)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('expanded-uri.txt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(exampleUri)

  await variables.fill('{\n "page": }')
  await expect(output).toHaveCount(0)
  await expand.click()
  const jsonError = t.errors.json.replace('{line}', '2').replace('{column}', '10')
  await expect(tool.getByRole('alert')).toHaveText(jsonError)
  await expect(variables).toHaveAccessibleDescription(`${t.variablesHint} ${jsonError}`)
  await expect(variables).toBeFocused()

  await template.fill('/café{/path:1}{?empty,missing,labels*}')
  await variables.fill('{"path":"🙂x","empty":"","labels":["a/b",true]}')
  await expand.click()
  await expect(output).toHaveValue('/caf%C3%A9/%F0%9F%99%82?empty=&labels=a%2Fb&labels=true')
  const omitted = tool.locator('summary')
  await expect(omitted).toHaveText(t.omitted.replace('{count}', '1'))
  await omitted.press('Enter')
  await expect(tool.getByText('missing', { exact: true })).toBeVisible()

  await template.fill('{?absent}')
  await variables.clear()
  await expand.click()
  await expect(tool.getByText(t.emptyResult, { exact: true })).toBeVisible()
  await expect(output).toHaveValue('')
  await expect(tool.getByRole('button', { name: workbench.copy, exact: true })).toBeEnabled()

  await example.click()
  await expand.click()
  await openFaq(page, 'en')
  await expect(page.locator('html')).toHaveClass(/light/)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('desktop-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(output).toHaveValue(exampleUri)
  await page.screenshot({ path: info.outputPath('desktop-dark.png'), fullPage: true })

  await clear.click()
  await expect(template).toBeFocused()
  await expect(template).toHaveValue('')
  await expect(variables).toHaveValue('')
  await expect(output).toHaveCount(0)
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await page.getByTestId('view-recent').click()
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page.getByTestId('view-recent')).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('link')).toHaveAttribute('href', route)
  expect(errors).toEqual([])
})

test.describe('mobile localization', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const locale of locales) {
    test(`${locale} search, expansion, syntax errors and FAQ`, async ({ page }, info) => {
      const { guide, t } = labels(locale)
      const prefix = locale === 'en' ? '' : `/${locale}`
      const width = ['ar', 'de', 'hi'].includes(locale) ? 320 : 390
      const colorScheme = locale === 'ar' ? 'dark' : 'light'
      const scripts: string[] = []
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const asset = new URL(request.url()).pathname
        if (/^\/assets\/.*\.js$/.test(asset)) scripts.push(asset)
      })
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme })
      await page.goto(prefix || '/')
      const search = page.getByTestId('tool-search')
      await expect(search).toBeInViewport()
      await search.fill(guide.name)
      const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name, exact: true })
      await expect(link).toHaveAttribute('href', `${prefix}${route}`)
      expect(scripts.filter(asset => asset.startsWith('/assets/messages-'))).toEqual([
        expect.stringMatching(`/messages-${locale}-`),
      ])
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(false)
      await link.click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${route}`)

      const { tool, template, variables, output, expand, example } = controls(page, locale)
      await expect(tool.getByRole('heading', { level: 1 })).toHaveText(guide.name)
      expect(scripts.some(asset => asset.startsWith('/assets/page-'))).toBe(true)
      await example.click()
      for (const editor of [template, variables]) {
        expect(await editor.evaluate(input => input.scrollHeight <= input.clientHeight + 1)).toBe(true)
      }
      await expand.click()
      await expect(output).toHaveValue(exampleUri)
      for (const field of [template, variables, output]) await expect(field).toHaveAttribute('dir', 'ltr')

      await template.fill('/{')
      await expect(output).toHaveCount(0)
      await expand.click()
      const position = new Intl.NumberFormat(locale, { useGrouping: false }).format(2)
      const templateError = t.errors.expression.replace('{position}', position)
      const alert = tool.getByRole('alert')
      await expect(alert).toHaveText(templateError)
      await expect(template).toHaveAttribute('aria-invalid', 'true')
      await expect(template).toHaveAccessibleDescription(`${t.templateHint} ${templateError}`)
      await expect(template).toBeFocused()
      if (locale === 'ar') {
        await alert.scrollIntoViewIfNeeded()
        await page.screenshot({ path: info.outputPath('ar-mobile-error.png') })
      }

      await example.click()
      await expand.click()
      await expect(output).toHaveValue(exampleUri)
      await openFaq(page, locale)
      expect(await page.locator('body').innerText()).not.toMatch(/(?:uriTemplate|tools\.uri-template-expander)\.[\w-]+/)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath(`${locale}-mobile-${colorScheme}.png`), fullPage: true })
      expect(errors).toEqual([])
    })
  }
})
