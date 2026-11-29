import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'fraction-calculator', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/fraction-additions/${locale}.json`, 'utf8'));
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

test('search, keyboard, exact operations, report copy/download and saved catalog access', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('rational arithmetic');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  const tool = page.locator(`[data-tool="${id}"]`), left = tool.locator('#fraction-left'), right = tool.locator('#fraction-right');
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(left).toBeFocused(); await page.keyboard.press('Tab'); await expect(right).toBeFocused();
  await page.keyboard.press('Tab'); await expect(tool.getByLabel('Operation', { exact: true })).toBeFocused();
  await left.press('Enter');
  await expect(tool.getByTestId('fraction-fraction')).toHaveText('59/24');
  await expect(tool.getByTestId('fraction-mixed')).toHaveText('2 11/24');
  await expect(tool.getByTestId('fraction-decimal')).toHaveText('2.458(3)');
  await tool.locator('summary').click();
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(report).toContain('(7/3) + (1/8) = 59/24');
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('fraction-result.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await left.fill('2/3'); await right.fill('9/4');
  for (const [op, expected] of [['subtract', '-19/12'], ['multiply', '3/2'], ['divide', '8/27']]) {
    await tool.locator('#fraction-operation').selectOption(op);
    await expect(tool.getByTestId('tool-output')).toHaveCount(0);
    await right.press('Enter'); await expect(tool.getByTestId('fraction-fraction')).toHaveText(expected);
  }
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(left).toHaveValue(''); await expect(right).toHaveValue(''); await expect(left).toBeFocused();
  await expect(tool.getByTestId('fraction-fraction')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('7/3');
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('rational arithmetic');
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile languages: discovery, success, errors, SEO and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.fraction, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), left = tool.locator('#fraction-left'), right = tool.locator('#fraction-right');
    const run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(left).toHaveAccessibleName(t.left); await expect(right).toHaveAccessibleName(t.right);
    await expect(left).toHaveAttribute('dir', 'ltr');
    await left.fill('7/3'); await right.fill('0.125'); await run.click();
    await expect(tool.getByTestId('fraction-fraction')).toHaveText('59/24');
    await expect(tool.getByTestId('fraction-decimal')).toHaveText('2.458(3)');
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    for (const [value, code] of [
      ['', 'empty'], ['1,5', 'syntax'], ['1/0', 'zeroDenominator'],
      ['1'.repeat(201), 'digitLimit'], ['x'.repeat(501), 'inputLimit'],
    ]) {
      await left.fill(value); await expect(tool.getByTestId('fraction-fraction')).toHaveCount(0); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]);
      await expect(left).toBeFocused(); await expect(left).toHaveAttribute('aria-invalid', 'true');
      await expect(left).toHaveAttribute('aria-describedby', 'fraction-hint fraction-error');
      await left.fill('1/3'); await expect(tool.getByRole('alert')).toHaveCount(0);
    }
    await tool.locator('#fraction-operation').selectOption('divide'); await right.fill('0/7'); await run.click();
    await expect(tool.getByRole('alert')).toHaveText(t.errors.divisionByZero);
    await expect(right).toBeFocused(); await expect(right).toHaveAttribute('aria-invalid', 'true');
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
    await right.fill('2'); await run.click(); await expect(tool.getByTestId('fraction-fraction')).toHaveText('1/6');
    expect(await tool.innerText()).not.toMatch(/fraction\.|tools\.fraction-calculator\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('desktop/mobile, light/dark and Arabic RTL: large exact values and decimal truncation', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).fraction;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`), left = tool.locator('#fraction-left'), right = tool.locator('#fraction-right');
        await tool.locator('#fraction-operation').selectOption('multiply');
        await left.fill('9'.repeat(200)); await right.fill('9'.repeat(200));
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('fraction-fraction')).toHaveText(String(BigInt('9'.repeat(200)) ** 2n));
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}-large.png`), fullPage: true });
        await left.fill('-1/109'); await right.fill('1'); await left.press('Enter');
        await expect(tool.getByTestId('fraction-truncated')).toHaveText(t.truncated);
        await expect(tool.getByTestId('fraction-fraction')).toHaveText('-1/109');
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}-decimal.png`), fullPage: true });
      }
    }
  }
});
