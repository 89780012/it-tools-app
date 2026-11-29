import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'idn-converter', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/idn-additions/${locale}.json`, 'utf8'))
const ascii = 'www.xn--bcher-kva.xn--r8jz45g', unicode = 'www.bücher.例え'
let errors: string[], external: string[]
test.beforeEach(async ({ page, baseURL }) => {
  errors = []; external = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === new URL(baseURL!).origin && !url.pathname.startsWith('/api/')) return route.continue()
    if (!['https://analytics.ahrefs.com/analytics.js', 'https://www.googletagmanager.com/gtag/js?id=G-8Q613219YV'].includes(url.href)) external.push(url.href)
    return route.abort()
  })
})
test.afterEach(() => { expect(errors).toEqual([]); expect(external).toEqual([]) })

test('discovery, keyboard, conversion, copy/download, bounds and saved tools', async ({ page }, info) => {
  await page.goto('/')
  await page.getByTestId('tool-search').fill('Punycode')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#idn-input'), t = messages('en').idn
  const run = tool.getByRole('button', { name: t.run, exact: true }), output = tool.getByTestId('tool-output')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await expect(input).toBeFocused()
  await page.keyboard.press('Tab'); await expect(run).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(tool.getByTestId('idn-ascii')).toHaveText(ascii)
  await expect(tool.getByTestId('idn-unicode')).toHaveText(unicode)
  await expect(output).toHaveValue(ascii)
  await tool.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(tool.getByRole('status')).toHaveText('Copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(ascii)
  await tool.locator('#idn-export').selectOption('unicode')
  await expect(output).toHaveValue(unicode)
  const pending = page.waitForEvent('download')
  await tool.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('domain.txt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(unicode)
  await tool.locator('#idn-export').selectOption('report')
  const report = await output.inputValue()
  expect(report).toContain(`${t.ascii}: ${ascii}`)
  expect(report).toContain(`2. xn--bcher-kva → bücher (13 ASCII bytes)`)
  await tool.getByRole('button', { name: 'Copy', exact: true }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report)
  const reportPending = page.waitForEvent('download')
  await tool.getByRole('button', { name: 'Download', exact: true }).click()
  const reportDownload = await reportPending
  expect(reportDownload.suggestedFilename()).toBe('idn-report.txt')
  expect(readFileSync((await reportDownload.path())!, 'utf8')).toBe(report)
  await page.screenshot({ path: info.outputPath('en-desktop-success.png'), fullPage: true })
  for (const [source, code] of [
    ['', 'empty'], ['x'.repeat(4097),'limit'], ['https://example.com','format'], ['xn--a.com','idna'],
    ['127.1','ip'], ['a..com','label'], ['a'.repeat(64)+'.com','labelLength'],
    [['a'.repeat(63),'b'.repeat(63),'c'.repeat(63),'d'.repeat(62)].join('.'),'domainLength'],
    ['ü'.repeat(58)+'.com','labelLength'], ['a\u200db.com','idna'], ['*.example.com','label'],
  ]) {
    await input.fill(source); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-invalid','true'); await expect(output).toHaveCount(0)
    await input.fill('example.com'); await expect(tool.getByRole('alert')).toHaveCount(0)
    await expect(input).toHaveAttribute('aria-invalid','false')
  }
  await input.fill('ü'.repeat(57)+'.com.'); await input.press('Enter')
  await expect(tool.getByTestId('idn-ascii')).toHaveText('xn--td'+'a'.repeat(57)+'.com.')
  const maxDomain = Array(127).fill('a').join('.')
  await input.fill(maxDomain); await input.press('Enter')
  await expect(tool.getByTestId('idn-counts')).toHaveText('127 labels · 253 ASCII bytes (excluding root dot)')
  await expect(tool.getByTestId('idn-ascii')).toHaveText(maxDomain)
  await tool.locator('summary').filter({ hasText: t.labels }).click()
  await expect(tool.getByTestId('idn-labels').locator('li')).toHaveCount(127)
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(output).toHaveCount(0)
  await input.fill('XN--BCHER-KVA.DE.'); await run.click()
  await expect(output).toHaveValue('xn--bcher-kva.de.')
  await page.goto('/'); await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog'); await dialog.getByRole('textbox').fill('IDNA')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
})

test('12 languages: mobile discovery, complete SEO, localized help and errors', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.idn, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(prefix || '/'); await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang',locale)
    await expect(page.locator('html')).toHaveAttribute('dir',locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',`https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href',`https://www.toolkitpub.com${language === 'en' ? '' : '/'+language}${path}`)
    for (const [selector, content] of [
      ['meta[name="description"]',meta.meta.description], ['meta[name="keywords"]',meta.meta.keywords],
      ['meta[property="og:title"]',meta.meta.title], ['meta[property="og:description"]',meta.meta.description],
      ['meta[property="og:url"]',`https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]',meta.meta.title], ['meta[name="twitter:description"]',meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content',content)
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#idn-input'), run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(tool.getByRole('heading',{level:1})).toHaveText(meta.name)
    await expect(tool.locator(`a[href="${prefix}/tools/dns-lookup"]`)).toContainText('AliDNS')
    await expect(input).toHaveAccessibleName(t.input); await expect(input).toHaveAttribute('dir','ltr')
    await input.fill('XN--BCHER-KVA.DE.'); await input.press('Enter')
    await expect(tool.getByTestId('idn-ascii')).toHaveText('xn--bcher-kva.de.')
    await expect(tool.getByTestId('idn-unicode')).toHaveText('bücher.de.')
    await tool.locator('#idn-export').selectOption('report')
    expect(await tool.getByTestId('tool-output').inputValue()).toContain(`${t.root}: ${t.yes}`)
    const help = tool.locator('summary').filter({hasText:t.helpTitle})
    await help.focus(); await page.keyboard.press('Enter')
    for (const key of ['hint','help','limits','scope']) await expect(tool.getByText(t[key],{exact:true})).toBeVisible()
    await page.keyboard.press('Enter'); await expect(tool.getByText(t.help,{exact:true})).toBeHidden()
    await tool.locator('summary').filter({hasText:t.labels}).click()
    await expect(tool.getByTestId('idn-labels').locator('li')).toHaveCount(2)
    await page.screenshot({path:info.outputPath(`${locale}-mobile-valid.png`),fullPage:true})
    for (const [source,code] of [
      ['', 'empty'], ['x'.repeat(4097), 'limit'], ['xn--a.com', 'idna'],
      ['127.1', 'ip'], ['a..com', 'label'], ['ü'.repeat(58)+'.com', 'labelLength'],
      [['a'.repeat(63),'b'.repeat(63),'c'.repeat(63),'d'.repeat(62)].join('.'), 'domainLength'],
      ['https://example.com', 'format'],
    ]) {
      await input.fill(source); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(input).toBeFocused()
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    await page.screenshot({path:info.outputPath(`${locale}-mobile-error.png`),fullPage:true})
    expect(await tool.innerText()).not.toMatch(/tools\.idn-converter\.|idn\.(?:errors|help|input)|workbench\./)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1)).toBe(true)
  }
})

test('mobile/desktop, light/dark and RTL: Arabic IDN and maximum label count', async ({ page }, info) => {
  for (const locale of ['en','ar']) {
    const t = messages(locale).idn, theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`,'utf8')).theme
    await page.goto(`${locale === 'en' ? '' : '/'+locale}${path}`)
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#idn-input')
    for (const width of [390,1440]) {
      await page.setViewportSize({width,height:900})
      for (const mode of ['light','dark']) {
        await page.getByRole('button',{name:'Toggle theme'}).click()
        await page.getByRole('menuitem',{name:theme[mode],exact:true}).click()
        await expect(page.locator('html')).toHaveClass(new RegExp(mode))
        await input.fill('مثال.إختبار'); await input.press('Enter')
        await expect(tool.getByTestId('idn-ascii')).toHaveText('xn--mgbh0fb.xn--kgbechtv')
        await expect(tool.getByTestId('idn-unicode')).toHaveText('مثال.إختبار')
        await tool.locator('#idn-export').selectOption('unicode')
        await expect(tool.getByTestId('tool-output')).toHaveValue('مثال.إختبار')
        await page.screenshot({path:info.outputPath(`${locale}-${width}-${mode}-idn.png`),fullPage:true})
        const maxDomain = Array(127).fill('a').join('.')
        await input.fill(maxDomain); await input.press('Enter')
        await tool.locator('#idn-export').selectOption('report')
        await tool.locator('summary').filter({hasText:t.labels}).click()
        await expect(tool.getByTestId('idn-labels').locator('li')).toHaveCount(127)
        expect(await tool.getByTestId('tool-output').inputValue()).toContain('127. a → a')
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1)).toBe(true)
        await page.screenshot({path:info.outputPath(`${locale}-${width}-${mode}-max.png`),fullPage:true})
      }
    }
  }
})
