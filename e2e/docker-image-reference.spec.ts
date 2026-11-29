import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
const id = 'docker-image-reference', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/docker-image-reference-additions/${locale}.json`, 'utf8'))
const workbench = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/core-additions/${locale}.json`, 'utf8')).workbench
const digest = `sha256:${'a'.repeat(64)}`
const expected = { registry: 'ghcr.io', repository: 'acme/api', tag: '1.2', digest,
  normalized: `ghcr.io/acme/api:1.2@${digest}`, pullTarget: `ghcr.io/acme/api@${digest}` }
const invalid = [
  ['', 'empty'], ['docker pull ubuntu', 'syntax'], ['acme/UPPER', 'repository'],
  ['localhost:70000/app', 'registry'], ['ubuntu:', 'tag'], ['ubuntu@sha256:abcd', 'digest'],
  ['a'.repeat(238), 'nameLength'], ['x'.repeat(1025), 'length'],
] as const
const reportFor = (t: Record<string, string>, result = expected) => [
  ...(['registry', 'repository', 'tag', 'digest', 'normalized', 'pullTarget'] as const).map(key => `${t[key]}: ${result[key] ?? t.none}`),
  `${t.resolution}: ${t.pinned}`,
].join('\n')

test('image references: discovery, success, errors, exact exports, keyboard and saved tools', async ({ page }, info) => {
  const t = messages('en').dockerImageReference, errors: string[] = [], requests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()) })
  await page.goto('/')
  // This category is near the end of the catalog, beyond the first page.
  await page.getByTestId('tool-search').fill(id)
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path)
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#image-reference-input')
  const run = tool.getByRole('button', { name: t.run, exact: true })
  await expect(input).toHaveAccessibleName(t.input)
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors.empty)
  await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAttribute('aria-describedby', 'image-reference-hint image-reference-error')
  await tool.getByRole('button', { name: 'Load example', exact: true }).click()
  await run.focus(); await page.keyboard.press('Enter')
  await expect(tool.getByRole('status').first()).toHaveText(t.pinned)
  const json = tool.getByRole('textbox', { name: t.json, exact: true })
  expect(JSON.parse(await json.inputValue())).toEqual(expected)
  await expect(tool.getByRole('textbox', { name: t.report, exact: true })).toHaveValue(reportFor(t))
  for (const [label, filename, value] of [
    [t.normalized, 'image-reference.txt', expected.normalized],
    [t.pullTarget, 'image-pull-target.txt', expected.pullTarget],
    [t.report, 'image-reference-report.txt', reportFor(t)],
    [t.json, 'image-reference.json', JSON.stringify(expected, null, 2)],
  ]) {
    const field = tool.getByRole('textbox', { name: label, exact: true }), controls = field.locator('../..')
    await expect(field).toHaveValue(value)
    await controls.getByRole('button', { name: 'Copy', exact: true }).click()
    await expect(controls.getByRole('status')).toHaveText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value)
    const pending = page.waitForEvent('download')
    await controls.getByRole('button', { name: 'Download', exact: true }).click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-result.png'), fullPage: true })
  for (const [value, code] of invalid) {
    await input.fill(value); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    await run.click(); await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
    await expect(input).toBeFocused(); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  }
  await page.screenshot({ path: info.outputPath('en-desktop-error.png'), fullPage: true })
  for (const [value, normalized, tag, pinned] of [
    ['ubuntu', 'docker.io/library/ubuntu:latest', 'latest', false],
    ['INDEX.DOCKER.IO/ubuntu:RC_1', 'docker.io/library/ubuntu:RC_1', 'RC_1', false],
    ['localhost:05000/my__app---test', 'localhost:5000/my__app---test:latest', 'latest', false],
    ['localhost:000001/api', 'localhost:1/api:latest', 'latest', false],
    ['[2001:0DB8::1]:65535/app:_', '[2001:db8::1]:65535/app:_', '_', false],
    [`ubuntu@${digest}`, `docker.io/library/ubuntu@${digest}`, null, true],
    [`alpine@sha512:${'b'.repeat(128)}`, `docker.io/library/alpine@sha512:${'b'.repeat(128)}`, null, true],
    [`a:${'T'.repeat(128)}`, `docker.io/library/a:${'T'.repeat(128)}`, 'T'.repeat(128), false],
    [' '.repeat(1018) + 'ubuntu', 'docker.io/library/ubuntu:latest', 'latest', false],
  ] as const) {
    await input.fill(value); await input.press('Enter')
    await expect(tool.getByRole('textbox', { name: t.normalized, exact: true })).toHaveValue(normalized)
    expect(JSON.parse(await json.inputValue()).tag).toBe(tag)
    await expect(tool.getByRole('status').first()).toHaveText(pinned ? t.pinned : t.mutable)
  }
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toBeFocused(); await expect(input).toHaveValue('')
  await expect(tool.getByRole('alert')).toHaveCount(0); await expect(tool.getByTestId('tool-output')).toHaveCount(0)
  await page.goto('/')
  for (const view of ['favorites', 'recent']) {
    await page.getByTestId(`view-${view}`).click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  }
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(id)
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('acme/api')
  expect(errors).toEqual([]); expect(requests).toEqual([])
})

test('12 languages: mobile search, localized success/errors/help/report and SEO', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const m = messages(locale), t = m.dockerImageReference, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`, w = workbench(locale)
    await page.goto(prefix || '/')
    await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#image-reference-input')
    const run = tool.getByRole('button', { name: t.run, exact: true })
    await expect(input).toHaveAccessibleName(t.input)
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name)
    if (locale === 'en') await expect(tool.getByText('Find and copy commonly used Docker commands in a quick reference guide.', { exact: true })).toBeVisible()
    if (locale === 'pt') {
      await expect(tool.getByRole('heading', { name: 'Referência rápida de comandos Docker', exact: true })).toBeVisible()
      await expect(tool.getByText('Encontre e copie comandos Docker comuns em um guia de referência rápida.', { exact: true })).toBeVisible()
    }
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href', `https://www.toolkitpub.com${language === 'en' ? '' : '/' + language}${path}`)
    for (const [selector, value] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', value)
    await tool.getByRole('button', { name: w.example, exact: true }).click(); await run.click()
    await expect(tool.getByRole('status').first()).toHaveText(t.pinned)
    expect(JSON.parse(await tool.getByRole('textbox', { name: t.json, exact: true }).inputValue())).toEqual(expected)
    await expect(tool.getByRole('textbox', { name: t.report, exact: true })).toHaveValue(reportFor(t))
    await tool.locator('summary').focus(); await page.keyboard.press('Enter')
    for (const key of ['syntaxHelp', 'normalizationHelp', 'privacyHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true })
    for (const [value, code] of invalid) {
      await input.fill(value); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code])
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(tool.getByTestId('tool-output')).toHaveCount(0)
    }
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true })
    await input.fill('ubuntu'); await run.click()
    await expect(tool.getByTestId('image-digest')).toHaveText(t.none)
    await expect(tool.getByRole('status').first()).toHaveText(t.mutable)
    expect(await tool.innerText()).not.toMatch(/dockerImageReference\.|tools\.docker-image-reference|undefined/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await tool.getByRole('button', { name: w.clear, exact: true }).click()
    await expect(input).toHaveValue(''); await expect(tool.getByRole('alert')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('maximum reference: desktop/mobile, RTL, light/dark and bounded keyboard scrolling', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) for (const width of [390, 1440]) for (const theme of ['light', 'dark']) {
    const t = messages(locale).dockerImageReference
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto(`${locale === 'en' ? '' : '/ar'}${path}`)
    await expect(page.locator('html')).toHaveClass(new RegExp(theme))
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#image-reference-input')
    const value = `${'a'.repeat(237)}:${'T'.repeat(128)}@sha512:${'b'.repeat(128)}`
    await input.fill(value); await input.press('Enter')
    const output = tool.getByRole('textbox', { name: t.json, exact: true })
    expect(JSON.parse(await output.inputValue()).repository).toHaveLength(245)
    expect(await output.evaluate(el => el.clientHeight)).toBeLessThanOrEqual(256)
    await output.focus(); await page.keyboard.press('Control+End')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Control+Home')
    await expect.poll(() => output.evaluate(el => el.scrollTop)).toBe(0)
    await expect(input).toHaveAttribute('dir', 'ltr')
    await expect(output).toHaveAttribute('dir', 'ltr')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-${width}-${theme}-maximum.png`), fullPage: true })
  }
})
