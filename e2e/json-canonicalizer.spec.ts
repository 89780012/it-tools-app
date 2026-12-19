import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales, type Locale } from '../src/i18n/config'

const id = 'json-canonicalizer'
const route = `/tools/${id}`
const exampleOutput = '{"10":"ten","2":"two","a":333333333.3333333,"items":[{"a":1,"b":2},3],"z":1e+30}'

type Messages = typeof import('../src/i18n/messages/json-canonicalizer-additions/en.json')
function labels(locale: Locale) {
  const messages = JSON.parse(readFileSync(`src/i18n/messages/${id}-additions/${locale}.json`, 'utf8')) as Messages
  const core = JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')) as { workbench: Record<string, string> }
  return { guide: messages.tools[id], t: messages.jsonCanonicalizer, workbench: core.workbench }
}

test('search, canonicalization, exports, validation and keyboard reset', async ({ page }) => {
  const { guide, t, workbench } = labels('en')
  await page.goto('/')
  await page.getByTestId('tool-search').fill('RFC 8785')
  await page.getByTestId(`tool-card-${id}`).getByRole('link', { name: guide.name, exact: true }).click()
  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByRole('textbox', { name: t.input, exact: true })
  const output = tool.getByRole('textbox', { name: t.output, exact: true })
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await expect(input).toBeFocused()
  await tool.getByRole('button', { name: t.canonicalize, exact: true }).press('Enter')
  await expect(output).toHaveValue(exampleOutput)
  await tool.getByRole('button', { name: workbench.copy, exact: true }).click()
  await expect(tool.getByText(workbench.copied, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exampleOutput)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    tool.getByRole('button', { name: workbench.download, exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toBe('canonical.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(exampleOutput)

  await input.fill('{"z":1,"a":[{"b":2,"a":1}]}')
  await tool.getByRole('button', { name: t.canonicalize, exact: true }).click()
  await expect(output).toHaveValue('{"a":[{"a":1,"b":2}],"z":1}')

  for (const [source, message] of [
    ['', t.empty],
    ['{"a":1,"a":2}', t.duplicateKey],
    ['1e400', t.nonFiniteNumber],
  ]) {
    await input.fill(source)
    await tool.getByRole('button', { name: t.canonicalize, exact: true }).click()
    await expect(tool.getByRole('alert')).toHaveText(message)
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
  }
  await tool.getByRole('button', { name: workbench.clear, exact: true }).click()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(tool.getByRole('alert')).toHaveCount(0)
})

test('all 12 locales render localized SEO, mobile RTL and FAQ answer', async ({ page }, testInfo) => {
  for (const locale of locales) {
    const { guide, t } = labels(locale)
    const prefix = locale === 'en' ? '' : `/${locale}`
    const width = locale === 'ar' ? 320 : 390
    await page.setViewportSize({ width, height: 844 })
    await page.goto(`${prefix}${route}`)
    await expect(page).toHaveTitle(`${guide.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${route}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    const tool = page.locator(`[data-tool="${id}"]`)
    const input = tool.getByRole('textbox', { name: t.input, exact: true })
    await input.fill('{"b":2,"a":1}')
    await tool.getByRole('button', { name: t.canonicalize, exact: true }).click()
    await expect(tool.getByRole('textbox', { name: t.output, exact: true })).toHaveValue('{"a":1,"b":2}')
    await expect(tool).not.toContainText(/jsonCanonicalizer\.|tools\.json-canonicalizer\./)
    const faq = guide.faq[0]
    const question = page.getByRole('button', { name: faq.question, exact: true })
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.press('Enter')
    await expect(page.getByText(faq.answer, { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    if (locale === 'zh' || locale === 'ar') await page.screenshot({ path: testInfo.outputPath(`${locale}-mobile.png`), fullPage: true })
  }
})

test('light and dark themes at desktop and mobile sizes', async ({ page }, testInfo) => {
  const { t, workbench } = labels('en')
  await page.goto(route)
  const tool = page.locator(`[data-tool="${id}"]`)
  await tool.getByRole('button', { name: workbench.example, exact: true }).click()
  await tool.getByRole('button', { name: t.canonicalize, exact: true }).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme.toLowerCase()}\\b`))
      await expect(tool.getByRole('textbox', { name: t.output, exact: true })).toHaveValue(exampleOutput)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.screenshot({ path: testInfo.outputPath(`${theme.toLowerCase()}-${width}.png`), fullPage: true })
    }
  }
})
