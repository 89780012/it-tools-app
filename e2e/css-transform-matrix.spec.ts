import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'css-transform-matrix'
const path = `/tools/${id}`
const example = 'translate(40px, 20px) scale(2, 3) rotate(90deg)'
const exampleMatrix = 'matrix(0, 3, -2, 0, 40, 20)'
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench

test('desktop calculation, browser reference, keyboard, exports and discovery', async ({ page }, info) => {
  const t = messages('en').cssTransformMatrix
  const w = workbench('en')
  const fatalErrors: string[] = []
  const toolAssets: string[] = []
  const apiRequests: string[] = []
  page.on('pageerror', error => fatalErrors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (/^\/assets\/page-[\w-]+\.js$/.test(pathname)) toolAssets.push(pathname)
    if (pathname.startsWith('/api/')) apiRequests.push(pathname)
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  expect(toolAssets).toHaveLength(0)
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)

  const tool = page.locator(`[data-tool="${id}"]`)
  const source = tool.getByRole('textbox', { name: t.source })
  const point = tool.getByRole('textbox', { name: t.point })
  const result = tool.getByRole('textbox', { name: t.matrix })
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await tool.getByRole('button', { name: w.example }).click()
  await expect(source).toBeFocused()
  await expect(source).toHaveValue(example)
  await point.press('Enter')
  await expect(result).toHaveValue(exampleMatrix)
  expect(toolAssets).toHaveLength(1)
  await expect(tool.getByTestId('mapped-point')).toHaveText('(30, 50)')
  await expect(tool.getByRole('status').first()).toContainText(t.done)
  await tool.getByRole('button', { name: w.copy, exact: true }).click()
  await expect(tool.getByRole('status').last()).toHaveText(w.copied)
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exampleMatrix)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: w.download, exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('transform-matrix.txt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(exampleMatrix)
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })

  const referenceSource = 'scale(-2, .5) translate(15px, 20px) rotate(30deg) skew(15deg, -20deg)'
  await source.fill(referenceSource)
  await expect(result).toHaveCount(0)
  await run.click()
  const toolResult = await result.inputValue()
  const comparison = await page.evaluate(({ referenceSource, toolResult }) => {
    const expected = new DOMMatrix(referenceSource)
    const actual = new DOMMatrix(toolResult)
    const point = new DOMPoint(10, 5)
    return [actual, expected].map(matrix => {
      const transformed = matrix.transformPoint(point)
      return [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f, transformed.x, transformed.y]
    })
  }, { referenceSource, toolResult })
  for (const [index, expected] of comparison[1].entries()) expect(comparison[0][index]).toBeCloseTo(expected, 5)

  await source.fill('scale(2) translate(50%)')
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.arguments.replace('{position}', '10'))
  await expect(source).toBeFocused()
  await expect(source).toHaveAttribute('aria-invalid', 'true')
  await expect(source).toHaveAttribute('aria-describedby', 'transform-source-hint transform-source-error')
  await expect(result).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  await source.fill('none')
  await point.fill('10px, 5')
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.point)
  await expect(point).toBeFocused()
  await expect(point).toHaveAttribute('aria-invalid', 'true')
  await expect(point).toHaveAttribute('aria-describedby', 'transform-point-hint transform-point-error')
  await point.fill('')
  await run.click()
  await expect(result).toHaveValue('matrix(1, 0, 0, 1, 0, 0)')
  await expect(tool.getByTestId('mapped-point')).toHaveCount(0)
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(source).toBeFocused()
  await expect(source).toHaveValue('')
  await expect(point).toHaveValue('')
  await expect(result).toHaveCount(0)

  await page.goto('/')
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('textbox')).toBeFocused()
  await dialog.getByRole('textbox').fill('DOMMatrix')
  const shortcutResult = dialog.locator(`a[href="${path}"]`)
  await shortcutResult.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(dialog).toBeHidden()
  expect(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('translate(40px')))).toBe(false)
  expect(fatalErrors).toEqual([])
  expect(apiRequests).toEqual([])
})

for (const locale of locales) {
  test(`${locale} localized discovery, calculation, error and expanded FAQ on mobile`, async ({ page }, info) => {
    const prefix = locale === 'en' ? '' : `/${locale}`
    const dictionary = messages(locale)
    const t = dictionary.cssTransformMatrix
    const content = dictionary.tools[id]
    const w = workbench(locale)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${prefix}/`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await page.getByTestId('tool-search').fill(content.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(content.name)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    const tool = page.locator(`[data-tool="${id}"]`)
    const source = tool.getByRole('textbox', { name: t.source })
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await tool.getByRole('button', { name: w.example }).click()
    await run.click()
    await expect(tool.getByRole('textbox', { name: t.matrix })).toHaveValue(exampleMatrix)
    await expect(tool.getByTestId('mapped-point')).toHaveText('(30, 50)')
    await expect(tool.getByText(t.mapped)).toBeVisible()
    await expect(page.getByText(content.introduction, { exact: true })).toBeVisible()
    for (const step of content.usage) await expect(page.getByText(step, { exact: true })).toBeVisible()
    const { question, answer } = content.faq[0]
    const questionControl = page.getByRole('button', { name: question, exact: true })
    const faqAnswer = page.getByText(answer, { exact: true })
    await expect(faqAnswer).toBeHidden()
    await questionControl.press('Enter')
    await expect(faqAnswer).toBeVisible()
    await faqAnswer.evaluate(async element => {
      const animations = element.closest('[data-slot="collapsible-content"]')?.getAnimations() ?? []
      await Promise.all(animations.map(animation => animation.finished))
    })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result-faq.png`), fullPage: true })
    await source.fill('rotateX(15deg)')
    await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.function.replace('{position}', '1'))
    await expect(source).toBeFocused()
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
  })
}

test('large input stays bounded with both themes on mobile and desktop in LTR and RTL', async ({ page }, info) => {
  const limitInput = 'scale(1)'.repeat(1500)
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).cssTransformMatrix
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const theme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: theme })
        await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
        const source = page.getByRole('textbox', { name: t.source })
        const run = page.getByRole('button', { name: t.run, exact: true })
        await source.fill(limitInput)
        await run.click()
        const result = page.getByRole('textbox', { name: t.matrix })
        await expect(result).toHaveValue('matrix(1, 0, 0, 1, 0, 0)')
        await expect(result).toHaveAttribute('dir', 'ltr')
        await expect(source).toHaveAttribute('dir', 'ltr')
        expect(await source.evaluate(element => element.clientHeight)).toBeLessThanOrEqual(112)
        expect(await result.evaluate(element => element.clientHeight)).toBeLessThanOrEqual(96)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-limit.png`), fullPage: true })
        await source.fill(`${limitInput} `)
        await run.click()
        await expect(page.getByRole('alert')).toHaveText(t.errors.length)
        await expect(result).toHaveCount(0)
      }
    }
  }
})
