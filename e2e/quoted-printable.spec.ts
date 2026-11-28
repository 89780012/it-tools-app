import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'
const id = 'quoted-printable'
const path = `/tools/${id}`
let errors: string[]
let blocked: string[]
test.beforeEach(async ({ page, baseURL }) => {
  errors = []
  blocked = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (
      url.origin === new URL(baseURL!).origin &&
      !url.pathname.startsWith('/api/')
    )
      return route.continue()
    blocked.push(url.href)
    return route.abort()
  })
})
test.afterEach(() => {
  expect(errors).toEqual([])
  expect([...new Set(blocked)].sort()).toEqual([
    'https://analytics.ahrefs.com/analytics.js',
    'https://www.googletagmanager.com/gtag/js?id=G-8Q613219YV',
  ])
})

test('search, encode/decode, exact clipboard/download, validation and clear', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByTestId('tool-search').fill('MIME email')
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  const tool = page.locator(`[data-tool="${id}"]`)
  const input = tool.getByLabel('Input data', { exact: true })
  const output = tool.getByLabel('Conversion result', { exact: true })
  const convert = tool.getByRole('button', { name: 'Convert', exact: true })
  const example = 'Hello=20=E4=B8=96=E7=95=8C!\r\nPrice=20=3D=2042=20=E2=82=AC'
  await tool.getByRole('button', { name: 'Load example' }).click()
  await convert.click()
  await expect(output).toHaveValue(example.replace(/\r\n/g, '\n'))
  await tool.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(tool.getByRole('status')).toHaveText('Copied')
  // Chromium's Linux clipboard preserves the exact canonical CRLF bytes.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    example,
  )
  const downloading = page.waitForEvent('download')
  await tool.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('encoded.qp.txt')
  expect(readFileSync((await download.path())!, 'utf8')).toBe(example)

  await input.fill('x'.repeat(76))
  await expect(output).toHaveCount(0)
  await convert.click()
  await expect(output).toHaveValue(`${'x'.repeat(75)}=\nx`)
  await tool.getByLabel('Operation').selectOption('decode')
  await expect(output).toHaveCount(0)
  await tool.getByRole('button', { name: 'Load example' }).click()
  await convert.click()
  await expect(output).toHaveValue('Hello 世界!\n')
  for (const [invalid, message] of [
    ['ok\n=G0', 'line 2'],
    ['a'.repeat(77), '76-character'],
    ['世界', 'non-ASCII'],
    ['=FF', 'not valid UTF-8'],
    ['=', 'Invalid =XX'],
  ]) {
    await input.fill(invalid)
    await convert.click()
    await expect(tool.getByRole('alert')).toContainText(message)
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', 'qp-hint qp-error')
    await expect(input).toBeFocused()
    await expect(output).toHaveCount(0)
  }
  await tool.getByLabel('Byte representation').selectOption('hex')
  await input.fill('=FF=00=0A=0D')
  await convert.click()
  await expect(output).toHaveValue('ff000a0d')
  await expect(tool.getByTestId('qp-bytes')).toHaveText('Byte count: 4')
  const hexDownloading = page.waitForEvent('download')
  await tool.getByRole('button', { name: 'Download', exact: true }).click()
  const hexFile = await hexDownloading
  expect(hexFile.suggestedFilename()).toBe('decoded.hex.txt')
  expect(readFileSync((await hexFile.path())!, 'utf8')).toBe('ff000a0d')
  await input.fill('=\n')
  await convert.click()
  await expect(output).toHaveValue('')
  await expect(tool.getByTestId('qp-bytes')).toHaveText('Byte count: 0')
  const emptyDownloading = page.waitForEvent('download')
  await tool.getByRole('button', { name: 'Download', exact: true }).click()
  const emptyFile = await emptyDownloading
  expect(emptyFile.suggestedFilename()).toBe('decoded.hex.txt')
  expect(readFileSync((await emptyFile.path())!, 'utf8')).toBe('')
  await tool.getByLabel('Operation').selectOption('encode')
  await input.fill('0x41')
  await convert.click()
  await expect(tool.getByRole('alert')).toContainText('complete hexadecimal')
  await input.fill('00 ff 0a')
  await convert.click()
  await expect(output).toHaveValue('=00=FF=0A')
  await expect(tool.getByRole('alert')).toHaveCount(0)
  await tool.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(tool.getByLabel('Operation')).toHaveValue('encode')
  await expect(tool.getByLabel('Byte representation')).toHaveValue('text')
  await expect(output).toHaveCount(0)
  await expect(tool.getByRole('alert')).toHaveCount(0)
})

test('all 12 mobile locales: conversions, localized errors, RTL and generated SEO', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of locales) {
    const messages = JSON.parse(
      readFileSync(
        `src/i18n/messages/quoted-printable-additions/${locale}.json`,
        'utf8',
      ),
    )
    const labels = messages.quotedPrintable
    const info = messages.tools[id]
    const route = `${locale === 'en' ? '' : `/${locale}`}${path}`
    const canonical = `https://www.toolkitpub.com${route}`
    expect((await page.goto(route))?.ok()).toBe(true)
    await expect(page).toHaveTitle(`${info.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('html')).toHaveAttribute(
      'dir',
      locale === 'ar' ? 'rtl' : 'ltr',
    )
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      canonical,
    )
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      info.meta.description,
    )
    const prerender = await page.evaluate(
      (html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html')
        return {
          title: doc.title,
          heading: doc.querySelector('[data-tool] h1')?.textContent,
          description: doc
            .querySelector('meta[name="description"]')
            ?.getAttribute('content'),
          canonical: doc
            .querySelector('link[rel="canonical"]')
            ?.getAttribute('href'),
          alternates: doc.querySelectorAll('link[rel="alternate"]').length,
        }
      },
      readFileSync(`dist${route}/index.html`, 'utf8'),
    )
    expect(prerender).toEqual({
      title: `${info.meta.title} - IT Tools Collection`,
      heading: info.name,
      description: info.meta.description,
      canonical,
      alternates: 12,
    })
    expect(readFileSync(`dist/sitemap-${locale}.xml`, 'utf8')).toContain(
      `<loc>${canonical}</loc>`,
    )
    const tool = page.locator(`[data-tool="${id}"]`)
    const input = tool.getByLabel(labels.data, { exact: true })
    const output = tool.getByLabel(labels.output, { exact: true })
    await input.fill('Hello 世界')
    await tool
      .getByRole('button', { name: labels.convert, exact: true })
      .click()
    await expect(output).toHaveValue('Hello=20=E4=B8=96=E7=95=8C')
    await tool.getByLabel(labels.operation).selectOption('decode')
    await input.fill('ok\n=G0')
    await tool
      .getByRole('button', { name: labels.convert, exact: true })
      .click()
    await expect(tool.getByRole('alert')).toHaveText(
      labels.invalidEscape.replace('{line}', '2'),
    )
    await expect(output).toHaveCount(0)
    await input.fill('=F0=9F=98=80')
    await tool
      .getByRole('button', { name: labels.convert, exact: true })
      .click()
    await expect(output).toHaveValue('😀')
    await expect(tool.getByRole('alert')).toHaveCount(0)
    expect(await tool.innerText()).not.toMatch(
      /quotedPrintable\.|tools\.quoted-printable\./,
    )
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true)
    if (locale === 'zh' || locale === 'ar')
      await page.screenshot({
        path: testInfo.outputPath(`${locale}-mobile.png`),
        fullPage: true,
      })
  }
})

test('mobile and desktop in light and dark themes', async ({
  page,
}, testInfo) => {
  await page.goto(path)
  const tool = page.locator(`[data-tool="${id}"]`)
  await tool.getByRole('button', { name: 'Load example' }).click()
  await tool.getByRole('button', { name: 'Convert', exact: true }).click()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of ['Light', 'Dark']) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByRole('menuitem', { name: theme, exact: true }).click()
      await expect(page.locator('html')).toHaveClass(
        new RegExp(`\\b${theme.toLowerCase()}\\b`),
      )
      await expect(page.getByRole('menu')).toBeHidden()
      await expect(tool.getByLabel('Conversion result')).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true)
      await page.screenshot({
        path: testInfo.outputPath(`${theme.toLowerCase()}-${width}.png`),
        fullPage: true,
      })
    }
  }
})
