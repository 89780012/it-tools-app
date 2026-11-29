import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'floating-point-converter', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/floating-point-additions/${locale}.json`, 'utf8'));

let errors: string[], external: string[];
test.beforeEach(async ({ page, baseURL }) => {
  errors = []; external = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(baseURL!).origin && !url.pathname.startsWith('/api/')) return route.continue();
    if (!['https://analytics.ahrefs.com/analytics.js', 'https://www.googletagmanager.com/gtag/js?id=G-8Q613219YV'].includes(url.href)) external.push(url.href);
    return route.abort();
  });
});
test.afterEach(() => { expect(errors).toEqual([]); expect(external).toEqual([]); });

test('discovery, keyboard, rounding, raw NaN, copy/download, favorites and history', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('IEEE 754');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#float-input');
  const run = tool.getByRole('button', { name: 'Convert', exact: true });
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toHaveValue('0.1'); await expect(input).toBeFocused();
  await page.keyboard.press('Tab'); await expect(run).toBeFocused(); await page.keyboard.press('Enter');
  await expect(tool.getByTestId('float-decimal')).toHaveText('0.10000000149011612');
  await expect(tool.getByTestId('float-hex')).toHaveText('3DCCCCCD');
  await expect(tool.getByTestId('float-exponent')).toHaveText('-4');
  await expect(tool.getByTestId('float-significand')).toHaveText('1.10011001100110011001101');
  await tool.locator('summary').focus(); await page.keyboard.press('Enter');
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(report).toContain('Precision:\n32'); expect(report).toContain('Hexadecimal word:\n3DCCCCCD');
  await tool.getByRole('button', { name: 'Copy', exact: true }).click(); await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('ieee754-report.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await tool.locator('#float-mode').selectOption('hex'); await expect(tool.getByTestId('float-result')).toHaveCount(0);
  await input.fill('FF800001'); await input.press('Enter');
  await expect(tool.getByTestId('float-kind')).toHaveText('NaN (not a number)');
  await expect(tool.getByTestId('float-hex')).toHaveText('FF800001'); await expect(tool.getByTestId('float-sign')).toHaveText('1');
  await tool.locator('#float-width').selectOption('64'); await expect(tool.getByTestId('float-result')).toHaveCount(0);
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(messages('en').floatingPoint.errors.hex);
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(tool.getByRole('alert')).toHaveCount(0);
  // Examples are valid in every mode and precision.
  for (const width of ['32','64']) for (const mode of ['decimal','hex','binary']) {
    await tool.locator('#float-width').selectOption(width); await tool.locator('#float-mode').selectOption(mode);
    await tool.getByRole('button', { name: 'Load example', exact: true }).click(); await run.click();
    await expect(tool.getByTestId('float-hex')).toHaveText(width === '32' ? '3DCCCCCD' : '3FB999999999999A');
  }
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('float mantissa');
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 languages: mobile discovery, SEO, bit decoding, specials and errors', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.floatingPoint, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
    await page.goto(prefix || '/'); await page.getByTestId('tool-search').fill(meta.name);
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`);
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12);
    for (const [selector, content] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', content);
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#float-input'), run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.input); await expect(input).toHaveAttribute('dir', 'ltr');
    await expect(tool.locator('#float-width')).toHaveAccessibleName(t.width);
    await expect(tool.locator('#float-mode')).toHaveAccessibleName(t.mode);
    for (const key of ['hint','help','formula']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible();
    await tool.locator('#float-width').selectOption('64'); await tool.locator('#float-mode').selectOption('hex');
    await input.fill('0x0000000000000001'); await input.press('Enter');
    await expect(tool.getByTestId('float-decimal')).toHaveText('5e-324');
    await expect(tool.getByTestId('float-kind')).toHaveText(t.kinds.subnormal);
    await expect(tool.getByTestId('float-exponent')).toHaveText('-1022');
    await expect(tool.getByTestId('float-storedExponent')).toHaveText('0');
    await tool.locator('summary').click();
    expect(await tool.getByTestId('tool-output').inputValue()).toContain(`${t.decimal}:\n5e-324`);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    for (const [value,kind,decimal] of [['8000000000000000','zero','-0'],['7FF0000000000000','infinity','Infinity'],['7FF0000000000001','nan','NaN']]) {
      await input.fill(value); await run.click();
      await expect(tool.getByTestId('float-kind')).toHaveText(t.kinds[kind]);
      await expect(tool.getByTestId('float-decimal')).toHaveText(decimal);
      await expect(tool.getByTestId('float-exponent')).toHaveText(t.na);
      await expect(tool.getByTestId('float-hex')).toHaveText(value);
    }
    await tool.locator('#float-width').selectOption('32'); await tool.locator('#float-mode').selectOption('binary');
    await input.fill('10111111100000000000000000000000'); await run.click();
    await expect(tool.getByTestId('float-decimal')).toHaveText('-1'); await expect(tool.getByTestId('float-sign')).toHaveText('1');
    for (const [mode,source,code] of [['decimal','x'.repeat(201),'limit'],['decimal','','empty'],['decimal','1e309','decimal'],['hex','0x123','hex'],['binary','2'.repeat(32),'binary']]) {
      await tool.locator('#float-mode').selectOption(mode); await input.fill(source); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(input).toBeFocused();
      await expect(input).toHaveAttribute('aria-invalid','true'); await expect(tool.getByTestId('float-result')).toHaveCount(0);
      if (code === 'binary') await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
      await input.fill('0'); await expect(tool.getByRole('alert')).toHaveCount(0); await expect(input).toHaveAttribute('aria-invalid','false');
    }
    expect(await tool.innerText()).not.toMatch(/floatingPoint\.|tools\.floating-point-converter\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('mobile/desktop light/dark and RTL keep bit words readable', async ({ page }, info) => {
  for (const locale of ['en','ar']) {
    const t = messages(locale).floatingPoint;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390,1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light','dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        await tool.locator('#float-width').selectOption('64');
        await tool.locator('#float-input').fill('-0.1');
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('float-hex')).toHaveText('BFB999999999999A');
        await expect(tool.getByTestId('float-binary')).toHaveAttribute('dir','ltr');
        await expect(tool.getByTestId('float-sign')).toHaveText('1');
        await tool.locator('summary').click();
        expect(await tool.getByTestId('tool-output').inputValue()).toContain(`${t.decimal}:\n-0.1`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}.png`), fullPage: true });
      }
    }
  }
});
