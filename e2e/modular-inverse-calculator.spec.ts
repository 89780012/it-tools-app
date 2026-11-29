import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'modular-inverse-calculator', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/modular-inverse-additions/${locale}.json`, 'utf8'));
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

test('discovery, keyboard, exact results, copy/download, clear and saved catalog entries', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('extended Euclidean');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), value = tool.locator('#inverse-value'), modulus = tool.locator('#inverse-modulus');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(value).toBeFocused(); await page.keyboard.press('Tab'); await expect(modulus).toBeFocused();
  await page.keyboard.press('Tab'); await expect(tool.getByRole('button', { name: 'Calculate', exact: true })).toBeFocused();
  await modulus.press('Enter');
  await expect(tool.getByTestId('inverse-inverse')).toHaveText('2753');
  await expect(tool.getByTestId('inverse-gcd')).toHaveText('1');
  await expect(tool.getByTestId('inverse-identity')).toHaveText('(17) × (-367) + (3120) × (2) = 1');
  await expect(tool.getByTestId('inverse-verification')).toHaveText('(17 × 2753) mod 3120 = 1');
  await tool.locator('summary').click();
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(report).toContain('Modular inverse: 2753');
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('modular-inverse.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await value.fill('6'); await expect(tool.getByTestId('tool-output')).toHaveCount(0);
  await modulus.fill('9'); await modulus.press('Enter');
  await expect(tool.getByTestId('inverse-inverse')).toHaveCount(0);
  await expect(tool.getByTestId('inverse-gcd')).toHaveText('3');
  await expect(tool.getByTestId('inverse-status')).toHaveText(messages('en').modularInverse.absent);
  await tool.locator('summary').click();
  expect(await tool.getByTestId('tool-output').inputValue()).toContain('Greatest common divisor: 3');
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(value).toHaveValue(''); await expect(modulus).toHaveValue(''); await expect(value).toBeFocused();
  await expect(tool.getByTestId('inverse-status')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('extended Euclidean');
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile languages: localized discovery, valid/noncoprime/error states, metadata and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.modularInverse, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), value = tool.locator('#inverse-value'), modulus = tool.locator('#inverse-modulus');
    const run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(value).toHaveAccessibleName(t.value); await expect(modulus).toHaveAccessibleName(t.modulus);
    await expect(value).toHaveAttribute('dir', 'ltr');
    await value.fill('-3'); await modulus.fill('11'); await run.click();
    await expect(tool.getByTestId('inverse-inverse')).toHaveText('7');
    await expect(tool.getByTestId('inverse-normalized')).toHaveText('8');
    await expect(tool.getByTestId('inverse-status')).toHaveText(t.exists);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    await value.fill('0'); await run.click();
    await expect(tool.getByTestId('inverse-status')).toHaveText(t.absent);
    await expect(tool.getByTestId('inverse-gcd')).toHaveText('11');
    await expect(tool.getByTestId('inverse-inverse')).toHaveCount(0);
    await expect(tool.getByTestId('inverse-verification')).toHaveCount(0);
    await expect(tool.getByRole('alert')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-noncoprime.png`), fullPage: true });
    for (const [input, code] of [['', 'empty'], ['1.5', 'syntax'], ['1'.repeat(201), 'digitLimit'], ['x'.repeat(501), 'inputLimit']]) {
      await value.fill(input); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]);
      await expect(value).toBeFocused(); await expect(value).toHaveAttribute('aria-invalid', 'true');
      await expect(value).toHaveAttribute('aria-describedby', 'inverse-hint inverse-error');
      await value.fill('3'); await expect(tool.getByRole('alert')).toHaveCount(0);
    }
    await modulus.fill('1'); await run.click();
    await expect(tool.getByRole('alert')).toHaveText(t.errors.modulus);
    await expect(modulus).toBeFocused(); await expect(modulus).toHaveAttribute('aria-invalid', 'true');
    await expect(tool.getByTestId('inverse-status')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
    await modulus.fill('11'); await modulus.press('Enter'); await expect(tool.getByTestId('inverse-inverse')).toHaveText('4');
    expect(await tool.innerText()).not.toMatch(/modularInverse\.|tools\.modular-inverse-calculator\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('desktop/mobile light/dark and Arabic RTL with maximum length integers', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).modularInverse;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        const m = BigInt('9'.repeat(200)), a = m - 1n;
        await tool.locator('#inverse-value').fill(String(a)); await tool.locator('#inverse-modulus').fill(String(m));
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('inverse-inverse')).toHaveText(String(a));
        await expect(tool.getByTestId('inverse-verification')).toHaveText(`(${a} × ${a}) mod ${m} = 1`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}-large.png`), fullPage: true });
      }
    }
  }
});
