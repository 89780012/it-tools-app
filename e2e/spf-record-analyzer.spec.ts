import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'spf-record-analyzer'
const path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/spf-record-analyzer-additions/${locale}.json`, 'utf8'))
const workbenchMessages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8'))

test('search discovers the tool and the English workflow handles success, errors, copy, download and clear', async ({ page }, info) => {
  const { tools, spfAnalyzer: t } = messages('en')
  const w = workbenchMessages('en').workbench
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await page.getByTestId('tool-search').fill(tools[id].name)
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page).toHaveURL(new RegExp(`${path}$`))

  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByRole('textbox', { name: t.input })
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await input.fill('v=spf1 ip4:192.0.2.0/24 include:_spf.example.net ~all')
  await input.press('Control+Enter')
  await expect(tool.getByTestId('spf-lookup-summary')).toHaveText(t.lookupSummary.replace('{count}', '1'))
  const output = tool.getByLabel(t.report)
  const report = await output.inputValue()
  expect(JSON.parse(report)).toMatchObject({ directDnsLookupTerms: 1, warnings: [] })
  await tool.getByRole('button', { name: w.copy, exact: true }).click()
  await expect(tool.locator('span[role="status"]')).toHaveText(w.copied)
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const downloadPromise = page.waitForEvent('download')
  await tool.getByRole('button', { name: w.download, exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('spf-analysis.json')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report)

  await input.fill('v=spf1 ip4:999.0.0.1 -all')
  await run.click()
  await expect(tool.getByRole('alert')).toHaveText(t.errors.ip4.replace('{term}', '2'))
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(output).toHaveCount(0)
  await tool.getByRole('button', { name: w.clear, exact: true }).click()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await page.screenshot({ path: info.outputPath('en-desktop-empty.png'), fullPage: true })
  await page.getByTestId('tool-page-favorite').click()
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  expect(errors).toEqual([])
})

test('localized discovery, analysis, error handling, SEO sections and FAQ in all 12 languages', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))

  for (const locale of locales) {
    const { tools, spfAnalyzer: t } = messages(locale)
    const meta = tools[id]
    const workbench = workbenchMessages(locale).workbench
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) {
      const languagePrefix = language === 'en' ? '' : `/${language}`
      await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`))
        .toHaveAttribute('href', `https://www.toolkitpub.com${languagePrefix}${path}`)
    }
    for (const [selector, content] of [
      ['meta[name="description"]', meta.meta.description],
      ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title],
      ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[property="og:type"]', 'website'],
      ['meta[property="og:image"]', 'https://www.toolkitpub.com/og-image.png'],
      ['meta[name="twitter:card"]', 'summary_large_image'],
      ['meta[name="twitter:title"]', meta.meta.title],
      ['meta[name="twitter:description"]', meta.meta.description],
      ['meta[name="twitter:image"]', 'https://www.toolkitpub.com/og-image.png'],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', content)

    const tool = page.locator(`[data-tool="${id}"]`)
    const input = tool.getByRole('textbox', { name: t.input })
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    expect(meta.usage[0]).toContain(t.input)
    expect(meta.usage[1]).toContain(t.run)
    for (const control of ['copy', 'download', 'example', 'clear']) expect(meta.usage[2]).toContain(workbench[control])
    await expect(input).toHaveAttribute('dir', 'ltr')
    await input.fill('v=spf1 ip4:192.0.2.1 -all')
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByTestId('spf-lookup-summary')).toContainText('0')
    await input.fill('v=spf1 ptr -all')
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByText(t.warnings.deprecatedPtr, { exact: true })).toBeVisible()
    expect(JSON.parse(await tool.getByLabel(t.report).inputValue()).warnings).toContain(t.warnings.deprecatedPtr)
    await input.fill('v=spf1 include: -all')
    await tool.getByRole('button', { name: t.run, exact: true }).click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.domain.replace('{term}', '2'))
    await expect(input).toBeFocused()
    await expect(page.locator('[data-tool-help="introduction"]')).toContainText(meta.introduction)
    await expect(page.locator('[data-tool-help="step"]')).toHaveCount(meta.usage.length)
    const question = meta.faq[0]
    const faqQuestion = page.getByRole('button', { name: question.question, exact: true })
    await faqQuestion.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-tool-help="answer"]').first()).toHaveText(question.answer)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    expect(await page.locator('body').innerText()).not.toMatch(/spfAnalyzer\.|tools\.spf-record-analyzer/)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true })
  }
  expect(errors).toEqual([])
})

test('mobile and desktop rendering works in light/dark themes, including RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const prefix = locale === 'en' ? '' : '/ar'
    const { spfAnalyzer: t } = messages(locale)
    for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 })
      await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
      await page.goto(`${prefix}${path}`)
      await expect(page.locator('html')).toHaveClass(new RegExp(theme))
      const tool = page.locator(`[data-tool="${id}"]`)
      await tool.getByRole('textbox', { name: t.input }).fill('v=spf1 include:_spf.example.net -all')
      await tool.getByRole('button', { name: t.run, exact: true }).click()
      await expect(tool.getByTestId('spf-lookup-summary')).toContainText('1')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}.png`), fullPage: true })
    }
  }
})
