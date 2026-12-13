import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { locales, type Locale } from '../src/i18n/config'
import { svgAlignments } from '../src/lib/svg-viewbox-calculator'
import { visibleToolsConfig } from '../src/lib/tools-config'

const id = 'svg-viewbox-calculator'
const path = `/tools/${id}`

function messages(locale: Locale) {
  const read = (group: string) => JSON.parse(readFileSync(new URL(
    `../src/i18n/messages/${group}-additions/${locale}.json`, import.meta.url,
  ), 'utf8'))
  const dictionary = read(id)
  return { content: dictionary.tools[id], labels: dictionary.svgViewBox, shared: read('core').workbench }
}

function form(page: Page, locale: Locale) {
  const { labels, shared } = messages(locale)
  const tool = page.locator(`[data-tool="${id}"]`)
  const button = (name: string) => tool.getByRole('button', { name, exact: true })
  const textbox = (name: string) => tool.getByRole('textbox', { name, exact: true })
  return {
    tool, button, labels, shared,
    viewBox: textbox(labels.viewBox),
    width: textbox(labels.width),
    height: textbox(labels.height),
    fit: tool.getByRole('combobox', { name: labels.fit }),
    alignment: tool.getByRole('combobox', { name: labels.alignment }),
    submit: button(labels.calculate),
    output: tool.getByRole('textbox', { name: labels.report }),
  }
}

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
}

test('keyboard discovery, export and catalog history on desktop', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors: string[] = []
  const apiCalls: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiCalls.push(request.url())
  })

  await page.goto('/')
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const category = sidebar.getByTestId('sidebar-category-frontend')
  const preview = category.locator('..').locator('a[href^="/tools/"]')
  await category.press('Enter')
  await expect(preview).toHaveCount(8)
  await expect(preview.first()).toHaveAttribute('href', '/tools/color-converter')
  await sidebar.getByTestId('sidebar-browse-frontend').press('Enter')
  await expect(page.getByTestId('category-frontend')).toHaveAttribute('aria-pressed', 'true')
  const frontend = visibleToolsConfig.find(group => group.id === 'frontend')!
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(frontend.tools.length)
  const card = page.getByTestId(`tool-card-${id}`)
  await expect(card.getByRole('link')).toHaveAttribute('href', path)
  await card.getByRole('button').press('Enter')
  await expect(card.getByRole('button')).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('svg viewbox calculator')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator(`a[href="${path}"]`)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.pathname === path)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', path)
  await expect(preview).toHaveCount(9)

  const { tool, button, viewBox, height, submit, output, labels, shared } = form(page, 'en')
  await submit.press('Enter')
  await expect(viewBox).toBeFocused()
  await expect(viewBox).toHaveAccessibleDescription(`${labels.hint} ${labels.errors.syntax}`)
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.syntax)
  await button(shared.example).press('Enter')
  await height.fill('180px')
  await height.press('Enter')
  await expect(height).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveText(labels.errors.size)
  await expect(output).toHaveCount(0)

  await height.fill('180')
  await height.press('Enter')
  await expect(tool.getByTestId('svg-viewbox-scale')).toHaveText('2 × 2')
  await expect(tool.locator('code')).toHaveText('viewBox="-20 -10 120 60" preserveAspectRatio="xMidYMid meet"')
  const report = await output.inputValue()
  expect(JSON.parse(report)).toEqual({
    viewport: { width: 240, height: 180 },
    viewBox: { x: -20, y: -10, width: 120, height: 60 },
    preserveAspectRatio: 'xMidYMid meet',
    matrix: [2, 0, 0, 2, 40, 50],
    visibleViewBox: { x: -20, y: -10, width: 120, height: 60 },
  })
  await button(shared.copy).press('Enter')
  await expect(tool.getByText(shared.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const [download] = await Promise.all([page.waitForEvent('download'), button(shared.download).press('Enter')])
  expect(download.suggestedFilename()).toBe('svg-viewbox.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)
  expect((await output.boundingBox())!.x).toBeGreaterThan((await viewBox.boundingBox())!.x)

  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`desktop-${theme.toLowerCase()}.png`), animations: 'disabled' })
  }

  await button(shared.clear).press('Enter')
  await expect(viewBox).toBeFocused()
  await expect(viewBox).toBeEmpty()
  await expect(output).toHaveCount(0)
  await page.getByTestId('header-catalog').click()
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click()
    await page.reload()
    await expect(card).toBeVisible()
    await expect(page.getByTestId(`view-${view}`)).toHaveAttribute('aria-pressed', 'true')
  }
  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.searchParams.get('view') === 'recent')
  await expect(card.getByRole('link')).toHaveAttribute('href', `/zh${path}`)
  expect(errors).toEqual([])
  expect(apiCalls).toEqual([])
})

test('matches native SVG transforms for each fit mode and alignment', async ({ page }) => {
  await page.goto(path)
  const { viewBox, width, height, fit, alignment, output, submit } = form(page, 'en')
  const box = '-20 -10 120 60'
  await viewBox.fill(box)
  async function compare(widthValue: string, heightValue: string, preserveAspectRatio: string) {
    await submit.click()
    const result = JSON.parse(await output.inputValue())
    expect(result.preserveAspectRatio).toBe(preserveAspectRatio)
    const native = await page.evaluate(({ box, widthValue, heightValue, preserveAspectRatio }) => {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g')
      svg.setAttribute('viewBox', box)
      svg.setAttribute('width', widthValue)
      svg.setAttribute('height', heightValue)
      svg.setAttribute('preserveAspectRatio', preserveAspectRatio)
      svg.style.position = 'absolute'
      svg.style.visibility = 'hidden'
      svg.append(group)
      document.body.append(svg)
      const { a, b, c, d, e, f } = group.getCTM()!
      svg.remove()
      return [a, b, c, d, e, f]
    }, { box, widthValue, heightValue, preserveAspectRatio })
    expect(result.matrix).toHaveLength(native.length)
    for (const [i, value] of native.entries()) expect(result.matrix[i]).toBeCloseTo(value, 5)
    return result
  }

  for (const [w, h] of [['240', '180'], ['480', '120']]) {
    await width.fill(w)
    await height.fill(h)
    for (const mode of ['meet', 'slice']) {
      await fit.selectOption(mode)
      for (const value of svgAlignments) {
        await alignment.selectOption(value)
        const result = await compare(w, h, `${value} ${mode}`)
        if (mode === 'meet') expect(result.visibleViewBox).toEqual({ x: -20, y: -10, width: 120, height: 60 })
        else if (w === '240') expect(result.visibleViewBox).toEqual({
          x: value.startsWith('xMin') ? -20 : value.startsWith('xMid') ? 0 : 20,
          y: -10, width: 80, height: 60,
        })
        else expect(result.visibleViewBox).toEqual({
          x: -20, y: value.endsWith('YMin') ? -10 : value.endsWith('YMid') ? 5 : 20,
          width: 120, height: 30,
        })
      }
    }
    await fit.selectOption('none')
    await expect(alignment).toBeDisabled()
    const result = await compare(w, h, 'none')
    expect(result.visibleViewBox).toEqual({ x: -20, y: -10, width: 120, height: 60 })
  }
})

for (const locale of locales) {
  test(`${locale} mobile search, validation, result and FAQ`, async ({ page }, info) => {
    const { content } = messages(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const rtl = locale === 'ar'
    await page.setViewportSize({ width: rtl || locale === 'de' ? 320 : 390, height: 844 })
    await page.emulateMedia({ colorScheme: rtl ? 'dark' : 'light', reducedMotion: 'reduce' })
    await page.goto(prefix || '/')
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await search.fill(content.name)
    const link = page.getByTestId(`tool-card-${id}`).getByRole('link', { name: content.name, exact: true })
    await expect(link).toHaveAttribute('href', prefix + path)
    await link.click()
    await expect(page.locator('main h1')).toHaveText(content.name)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
    await expect(page.locator('html')).toHaveClass(rtl ? /\bdark\b/ : /\blight\b/)
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', content.meta.title)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', /\/og-image\.png$/)

    const { tool, button, viewBox, width, fit, submit, output, labels, shared } = form(page, locale)
    await button(shared.example).click()
    await viewBox.fill('0,,0,120,60')
    await submit.click()
    await expect(viewBox).toBeFocused()
    await expect(viewBox).toHaveAttribute('aria-invalid', 'true')
    await expect(tool.getByRole('alert')).toHaveText(labels.errors.syntax)
    await expect(output).toHaveCount(0)
    if (rtl) {
      await checkWidth(page)
      await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), animations: 'disabled' })
    }

    await button(shared.example).click()
    await fit.selectOption('slice')
    await submit.click()
    const report = JSON.parse(await output.inputValue())
    expect(report.matrix).toEqual([3, 0, 0, 3, 0, 30])
    expect(report.visibleViewBox).toEqual({ x: 0, y: -10, width: 80, height: 60 })
    await expect(tool.getByTestId('svg-viewbox-scale')).toHaveText(`${new Intl.NumberFormat(locale).format(3)} × ${new Intl.NumberFormat(locale).format(3)}`)
    await expect(viewBox).toHaveAttribute('dir', 'ltr')
    await expect(tool.locator('code')).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveAttribute('dir', 'ltr')
    expect((await output.boundingBox())!.y).toBeGreaterThan((await width.boundingBox())!.y)
    await expect(tool).not.toContainText(/svgViewBox\.|workbench\./)
    await expect(tool.locator('figcaption')).toHaveText(labels.preview)

    const faq = content.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    const answer = page.getByText(faq.answer, { exact: true })
    await expect(answer).toBeHidden()
    await question.press('Enter')
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(answer).toBeVisible()
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    await checkWidth(page)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true, animations: 'disabled' })
  })
}
