import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { scheduleExample } from '../src/lib/critical-path-calculator'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'critical-path-calculator'
const route = `/tools/${id}`
type Messages = typeof import('../src/i18n/messages/critical-path-calculator-additions/en.json')
type Shared = typeof import('../src/i18n/messages/core-additions/en.json')

function controls(page: Page, locale: Locale = 'en') {
  const { tools, criticalPathCalculator: t } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/${id}-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Messages
  const { workbench: w } = JSON.parse(readFileSync(
    new URL(`../src/i18n/messages/core-additions/${locale}.json`, import.meta.url), 'utf8',
  )) as Shared
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  return {
    tool, t, w, button, guide: tools[id], run: button(t.calculate),
    source: tool.getByRole('textbox', { name: t.source, exact: true }),
    status: tool.getByRole('status').first(), error: tool.getByRole('alert'),
    path: tool.getByRole('list', { name: t.path, exact: true }),
    tasks: tool.getByRole('list', { name: t.taskTimings, exact: true }),
    export: tool.getByRole('group', { name: t.report, exact: true }),
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://www.googletagmanager.com/**', request => request.abort())
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
})

test('diagnoses invalid dependencies, calculates timings, exports all tasks and clears results', async ({ page }) => {
  await page.goto(route)
  const f = controls(page)
  await f.source.fill('Build | 2\n\nCheck | 1 | Missing')
  await f.run.press('Enter')
  await expect(f.error).toHaveText('Line 3 refers to an undefined prerequisite. Missing')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveAttribute('aria-invalid', 'true')
  await expect(f.source).toHaveAttribute('aria-describedby', /critical-path-calculator-error/)
  await expect(f.export).toHaveCount(0)

  await f.source.fill('Build | 2 | Check\nCheck | 1 | Build')
  await f.run.press('Enter')
  await expect(f.error).toHaveText(`${f.t.errors.cycle} Build → Check → Build`)

  await f.source.fill(`${scheduleExample}\nTranslation | 0.1\nDocs | 0.2 | Translation`)
  await f.run.press('Enter')
  await expect(f.source).not.toHaveAttribute('aria-invalid')
  await expect(f.error).toHaveCount(0)
  await expect(f.path.getByRole('listitem')).toHaveText(['Design', 'API', 'QA', 'Release'])
  await expect(f.status).toHaveText('Project duration 8.5 · Critical tasks 4')
  const interfaceTask = f.tasks.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Interface', exact: true }) })
  await expect(interfaceTask.locator('dd')).toHaveText(['3', '2.5', '5.5', '3.5', '6.5', '1'])
  await expect(f.tasks.getByRole('listitem')).toHaveCount(6)
  await f.button('Next').press('Enter')
  await expect(f.tasks.getByRole('listitem')).toHaveCount(2)
  await expect(f.tasks.getByRole('heading', { name: 'Release', exact: true })).toBeVisible()
  await expect(f.button('Next')).toBeDisabled()
  await f.button('Previous').press('Enter')
  await expect(interfaceTask).toBeVisible()

  await f.button(f.w.copy).press('Enter')
  await expect(f.export.getByRole('status')).toHaveText(f.w.copied)
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  const report = JSON.parse(copied)
  expect(report.duration).toBe(8.5)
  expect(report.tasks).toHaveLength(8)
  expect(report.tasks.find(task => task.name === 'Docs')).toMatchObject({ earliestFinish: 0.3, totalFloat: 8.2 })
  const [download] = await Promise.all([page.waitForEvent('download'), f.button(f.w.download).click()])
  expect(download.suggestedFilename()).toBe('critical-path.json')
  expect(readFileSync(await download.path(), 'utf8')).toBe(copied)

  await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', {
    value: async () => { throw new DOMException('Clipboard unavailable', 'NotAllowedError') },
  }))
  await f.button(f.w.copy).press('Enter')
  await expect(f.export.getByRole('status')).toHaveText(f.t.copyError)

  await f.source.fill('Other | 1')
  await expect(f.export).toHaveCount(0)
  await f.button(f.w.clear).press('Enter')
  await expect(f.source).toBeFocused()
  await expect(f.source).toHaveValue('')
  await expect(f.status).toHaveText(f.t.waiting)
  await expect(f.tasks).toHaveCount(0)
})

test('finds the tool through search, full category, favorites and recent history', async ({ page }) => {
  const search = page.getByTestId('tool-search')
  const card = page.getByTestId(`tool-card-${id}`)
  await page.goto('/zh')
  await expect(search).toBeEditable()
  await search.fill('总时差')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${route}`)

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = visibleToolsConfig.find(group => group.id === 'developer')!
  const developer = sidebar.getByTestId(`sidebar-category-${category.id}`)
  if (await developer.getAttribute('aria-expanded') === 'false') await developer.click()
  const previews = developer.locator('..').locator('a[href*="/tools/"]')
  expect(await previews.evaluateAll(links => links.map(link => link.getAttribute('href'))))
    .toEqual(category.tools.slice(0, 8).map(tool => tool.path))
  await sidebar.getByTestId(`sidebar-browse-${category.id}`).click()
  await expect(page.getByTestId(`category-${category.id}`)).toHaveAttribute('aria-pressed', 'true')
  const targetPage = Math.floor(category.tools.findIndex(tool => tool.id === id) / 36)
  for (let current = 0; current < targetPage; current++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(card.getByRole('link')).toHaveAttribute('href', route)

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('total float')
  const match = dialog.locator(`a[href="${route}"]`)
  await expect(match).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(match).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(controls(page).tool).toBeVisible()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
  await expect(page.getByRole('main').locator('a[href="/tools/dependency-sorter"]')).toBeVisible()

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

test('renders localized interactions and help in all 12 languages at 320 pixels', async ({ page }, info) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.setViewportSize({ width: 320, height: 844 })

  for (const locale of locales) {
    const localized = `${locale === 'en' ? '' : `/${locale}`}${route}`
    await page.goto(localized)
    const f = controls(page, locale)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', locale)
    await expect(html).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${localized}`)
    await expect(f.tool.getByRole('heading', { level: 1, name: f.guide.name, exact: true })).toBeVisible()

    const numbers = new Intl.NumberFormat(locale)
    await f.run.click()
    await expect(f.error).toHaveText(f.t.errors.empty)
    await expect(f.source).toBeFocused()
    await f.source.fill('Test | 0.001')
    await f.run.click()
    await expect(f.error).toHaveText(f.t.errors.duration.replace('{line}', numbers.format(1)).replace('{duration}', numbers.format(1_000_000)))
    await f.button(f.w.example).click()
    await expect(f.source).toHaveValue(scheduleExample)
    await expect(f.source).toHaveCSS('direction', 'ltr')
    await f.run.click()
    await expect(f.error).toHaveCount(0)
    await expect(f.status).toHaveText(f.t.summary.replace('{time}', numbers.format(8.5)).replace('{count}', numbers.format(4)))
    await expect(f.path.getByRole('listitem')).toHaveCount(4)
    await expect(f.tasks.getByRole('listitem')).toHaveCount(6)
    await expect(f.tasks.getByText(f.t.critical, { exact: true })).toHaveCount(4)
    await expect(f.export).toBeVisible()

    await expect(page.getByText(f.guide.introduction, { exact: true })).toBeVisible()
    for (const step of f.guide.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const faq = f.guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/(?:criticalPathCalculator|tools\.critical-path-calculator|workbench|catalogNavigation)\.[a-zA-Z]\w*/)
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth + 1)).toBe(true)

    if (['ar', 'de', 'hi', 'zh'].includes(locale)) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${locale}-320px.png`), fullPage: true, animations: 'disabled' })
    }
  }
  const lastPage = controls(page, locales.at(-1)!)
  const longName = 'W'.repeat(80)
  await lastPage.source.fill(`${longName} | 2`)
  await lastPage.run.click()
  await expect(lastPage.path.getByRole('listitem')).toHaveText(longName)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  expect(pageErrors).toEqual([])
})

test('fits phone and desktop in both themes', async ({ page }, info) => {
  await page.goto(route)
  const f = controls(page)
  await f.button(f.w.example).press('Enter')
  await f.run.press('Enter')

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(f.tasks.getByRole('listitem')).toHaveCount(6)
      const input = (await f.source.boundingBox())!
      const result = (await f.status.boundingBox())!
      if (width === 390) expect(result.y).toBeGreaterThan(input.y + input.height)
      else expect(result.x).toBeGreaterThan(input.x + input.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: info.outputPath(`${width}-${theme.toLowerCase()}.png`), fullPage: true, animations: 'disabled' })
    }
  }
})
