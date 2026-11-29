import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { locales } from '../src/i18n/config'

const id = 'bitwise-calculator', path = `/tools/${id}`
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/bitwise-additions/${locale}.json`, 'utf8'))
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

test('discovery, keyboard, exact results, export, errors and saved tools', async ({ page }, info) => {
  const t = messages('en').bitwise
  await page.goto('/')
  await page.getByTestId('tool-search').fill('bitmask')
  await page.getByTestId(`favorite-${id}`).click()
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href',path)
  const tool=page.locator(`[data-tool="${id}"]`),a=tool.locator('#bitwise-a'),b=tool.locator('#bitwise-b')
  const run=tool.getByRole('button',{name:t.run,exact:true}),output=tool.getByTestId('tool-output')
  await tool.getByRole('button',{name:'Load example',exact:true}).click()
  await expect(a).toBeFocused()
  await page.keyboard.press('Tab'); await expect(b).toBeFocused()
  await page.keyboard.press('Tab'); await expect(run).toBeFocused(); await page.keyboard.press('Enter')
  await expect(tool.getByTestId('bitwise-unsigned')).toHaveText('90')
  await expect(tool.getByTestId('bitwise-hex')).toHaveText('0x5A')
  expect(await output.inputValue()).toContain(`${t.operation}: ${t.operations.xor}`)
  expect(await output.inputValue()).toContain(`${t.a}: 0xF0`)
  const report=await output.inputValue()
  await tool.getByRole('button',{name:'Copy',exact:true}).click()
  await expect(tool.getByRole('status')).toHaveText('Copied')
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(report)
  const pending=page.waitForEvent('download')
  await tool.getByRole('button',{name:'Download',exact:true}).click()
  const download=await pending
  expect(download.suggestedFilename()).toBe('bitwise-report.txt')
  expect(readFileSync((await download.path())!,'utf8')).toBe(report)
  for (const [op,unsigned,signed] of [['and','160','-96'],['or','250','-6'],['xor','90','90'],['not','15','15'],['shl','224','-32'],['shr','120','120'],['sar','248','-8']]) {
    await tool.locator('#bitwise-operation').selectOption(op)
    await expect(output).toHaveCount(0)
    await run.click()
    await expect(tool.getByTestId('bitwise-unsigned')).toHaveText(unsigned)
    await expect(tool.getByTestId('bitwise-signed')).toHaveText(signed)
  }
  await tool.locator('#bitwise-width').selectOption('64')
  await tool.locator('#bitwise-operation').selectOption('or')
  await a.fill('18446744073709551615'); await b.fill('0'); await b.press('Enter')
  await expect(tool.getByTestId('bitwise-signed')).toHaveText('-1')
  await expect(tool.getByTestId('bitwise-binary')).toHaveText('0b'+'1'.repeat(64))
  await tool.locator('#bitwise-export').selectOption('hex')
  await expect(output).toHaveValue('0xFFFFFFFFFFFFFFFF')
  await tool.getByRole('button',{name:'Copy',exact:true}).click()
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('0xFFFFFFFFFFFFFFFF')
  const rawPending=page.waitForEvent('download')
  await tool.getByRole('button',{name:'Download',exact:true}).click()
  const raw=await rawPending
  expect(raw.suggestedFilename()).toBe('bitwise-result.txt')
  expect(readFileSync((await raw.path())!,'utf8')).toBe('0xFFFFFFFFFFFFFFFF')
  await page.screenshot({path:info.outputPath('en-desktop-64bit.png'),fullPage:true})
  await tool.locator('#bitwise-operation').selectOption('sar')
  await tool.locator('#bitwise-shift').fill('64'); await run.click()
  await expect(tool.getByTestId('bitwise-signed')).toHaveText('-1')
  await tool.locator('#bitwise-operation').selectOption('shr'); await run.click()
  await expect(tool.getByTestId('bitwise-unsigned')).toHaveText('0')
  for (const [source,code] of [['','empty'],['1e2','integer'],['x'.repeat(201),'limit'],['18446744073709551616','range'],['-9223372036854775809','range']]) {
    await a.fill(source); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(a).toBeFocused()
    await expect(a).toHaveAttribute('aria-invalid','true'); await expect(output).toHaveCount(0)
  }
  await a.fill('1'); await expect(tool.getByRole('alert')).toHaveCount(0)
  await tool.locator('#bitwise-operation').selectOption('and'); await b.fill('bad'); await run.click()
  await expect(b).toBeFocused(); await expect(tool.getByRole('alert')).toHaveText(t.errors.integer)
  await tool.getByRole('button',{name:'Clear',exact:true}).click()
  await expect(a).toHaveValue(''); await expect(b).toHaveValue(''); await expect(a).toBeFocused()
  await expect(tool.locator('#bitwise-width')).toHaveValue('32')
  await expect(tool.locator('#bitwise-operation')).toHaveValue('and'); await expect(output).toHaveCount(0)
  await page.goto('/'); await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible()
  await page.keyboard.press('Control+k')
  const dialog=page.getByRole('dialog'); await dialog.getByRole('textbox').fill('two complement')
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`))
})

test('all 12 languages: mobile discovery, SEO, help, results and errors', async ({ page }, info) => {
  await page.setViewportSize({width:390,height:844})
  for (const locale of locales) {
    const m=messages(locale),t=m.bitwise,meta=m.tools[id],prefix=locale==='en'?'':`/${locale}`
    await page.goto(prefix||'/'); await page.getByTestId('tool-search').fill(meta.name)
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click()
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`)
    await expect(page.locator('html')).toHaveAttribute('lang',locale)
    await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',`https://www.toolkitpub.com${prefix}${path}`)
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12)
    for (const language of locales) await expect(page.locator(`link[rel="alternate"][hreflang="${language}"]`)).toHaveAttribute('href',`https://www.toolkitpub.com${language==='en'?'':'/'+language}${path}`)
    for (const [selector,content] of [
      ['meta[name="description"]',meta.meta.description],['meta[name="keywords"]',meta.meta.keywords],
      ['meta[property="og:title"]',meta.meta.title],['meta[property="og:description"]',meta.meta.description],
      ['meta[property="og:url"]',`https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]',meta.meta.title],['meta[name="twitter:description"]',meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content',content)
    const tool=page.locator(`[data-tool="${id}"]`),a=tool.locator('#bitwise-a'),b=tool.locator('#bitwise-b')
    const run=tool.getByRole('button',{name:t.run,exact:true})
    await expect(tool.getByRole('heading',{level:1})).toHaveText(meta.name)
    await expect(a).toHaveAccessibleName(t.a); await expect(a).toHaveAttribute('dir','ltr')
    await a.fill('-128'); await b.fill('1'); await tool.locator('#bitwise-width').selectOption('8'); await b.press('Enter')
    await expect(tool.getByTestId('bitwise-range')).toHaveText(t.range.replace('{min}','\u2066-128\u2069').replace('{max}','\u2066255\u2069'))
    await expect(tool.getByTestId('bitwise-unsigned')).toHaveText('0')
    await tool.locator('#bitwise-operation').selectOption('sar'); await run.click()
    await expect(tool.getByTestId('bitwise-signed')).toHaveText('-64')
    const report=await tool.getByTestId('tool-output').inputValue()
    expect(report).toContain(`${t.operation}: ${t.operations.sar}`); expect(report).toContain(`${t.shift}: 1`)
    expect(report).toContain(`${t.a}: -128`)
    const summary=tool.locator('summary'); await summary.focus(); await page.keyboard.press('Enter')
    for (const key of ['help','shifts','limits']) await expect(tool.getByText(t[key],{exact:true})).toBeVisible()
    await page.screenshot({path:info.outputPath(`${locale}-mobile-help.png`),fullPage:true})
    await page.keyboard.press('Enter'); await expect(tool.getByText(t.help,{exact:true})).toBeHidden()
    for (const [source,code] of [['','empty'],['1.5','integer'],['1'.repeat(201),'limit'],['256','range']]) {
      await a.fill(source); await run.click()
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(a).toBeFocused()
    }
    await a.fill('-128'); await tool.locator('#bitwise-shift').fill('9'); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.shift)
    await expect(tool.locator('#bitwise-shift')).toBeFocused()
    await tool.locator('#bitwise-shift').fill('0'.repeat(201)); await run.click()
    await expect(tool.getByRole('alert')).toHaveText(t.errors.limit)
    await page.screenshot({path:info.outputPath(`${locale}-mobile-error.png`),fullPage:true})
    expect(await tool.innerText()).not.toMatch(/tools\.bitwise-calculator\.|bitwise\.(?:errors|help|input)|workbench\./)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true)
  }
})

test('mobile and desktop, light and dark, RTL with maximum binary output', async ({ page }, info) => {
  for (const locale of ['en','ar']) {
    const t=messages(locale).bitwise,theme=JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`,'utf8')).theme
    await page.goto(`${locale==='en'?'':'/'+locale}${path}`)
    const tool=page.locator(`[data-tool="${id}"]`)
    for (const width of [390,1440]) {
      await page.setViewportSize({width,height:900})
      for (const mode of ['light','dark']) {
        await page.getByRole('button',{name:'Toggle theme'}).click()
        await page.getByRole('menuitem',{name:theme[mode],exact:true}).click()
        await expect(page.locator('html')).toHaveClass(new RegExp(mode))
        await tool.locator('#bitwise-width').selectOption('64'); await tool.locator('#bitwise-operation').selectOption('not')
        await tool.locator('#bitwise-a').fill('0'); await tool.getByRole('button',{name:t.run,exact:true}).click()
        await expect(tool.getByTestId('bitwise-binary')).toHaveText('0b'+'1'.repeat(64))
        await expect(tool.getByTestId('bitwise-signed')).toHaveText('-1')
        await tool.locator('#bitwise-export').selectOption('binary')
        await expect(tool.getByTestId('tool-output')).toHaveValue('0b'+'1'.repeat(64))
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true)
        await page.screenshot({path:info.outputPath(`${locale}-${width}-${mode}.png`),fullPage:true})
      }
    }
  }
})
