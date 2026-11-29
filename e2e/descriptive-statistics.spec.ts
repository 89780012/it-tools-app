import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'descriptive-statistics', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/statistics-additions/${locale}.json`, 'utf8'));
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

test('discovery, keyboard, example, validation, report copy/download and saved access', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('standard deviation');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#statistics-input');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toBeFocused(); await page.keyboard.press('Tab');
  await expect(tool.getByRole('button', { name: 'Calculate', exact: true })).toBeFocused();
  await input.focus(); await input.press('Control+Enter');
  await expect(tool.getByTestId('statistics-mean')).toHaveText('5');
  await expect(tool.getByTestId('statistics-populationStdDev')).toHaveText('2');
  await expect(tool.getByTestId('statistics-outliers')).toHaveText('1');
  await tool.locator('summary').click();
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(report).toContain('First quartile (Q1): 4');
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('statistics-report.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await input.fill('1 nope 3'); await expect(tool.getByTestId('statistics-mean')).toHaveCount(0);
  await input.press('Control+Enter');
  await expect(tool.getByRole('alert')).toHaveText(messages('en').statistics.errors.syntax.replace('{index}', '2'));
  await expect(input).toBeFocused();
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused();
  await expect(tool.getByTestId('tool-output')).toHaveCount(0); await expect(tool.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('nope');
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('quartile'); await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press('Enter'); await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile languages: search, SEO, success, all error types and singleton boundary', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.statistics, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#statistics-input');
    const run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.input); await expect(input).toHaveAttribute('dir', 'ltr');
    await input.fill('2, 4, 4, 4, 5, 5, 7, 9'); await run.click();
    await expect(tool.getByTestId('statistics-count')).toHaveText('8');
    await expect(tool.getByTestId('statistics-mean')).toHaveText('5');
    await expect(tool.getByTestId('statistics-q3')).toHaveText('5.5');
    for (const [value, code] of [
      ['', 'empty'], ['1 false 3', 'syntax'], ['1 1e101', 'range'], ['0'.repeat(200001), 'inputLimit'], [Array(10001).fill('0').join(' '), 'countLimit'],
    ]) {
      await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{index}', '2'));
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', 'statistics-hint statistics-error');
      await expect(tool.getByTestId('statistics-mean')).toHaveCount(0);
      if (locale === 'ar' && code === 'syntax') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true });
    }
    await input.fill('-7'); await expect(tool.getByRole('alert')).toHaveCount(0); await run.click();
    await expect(tool.getByTestId('statistics-sampleVariance')).toHaveText(t.unavailable);
    await expect(tool.getByTestId('statistics-populationVariance')).toHaveText('0');
    await input.fill('2, 4, 4, 4, 5, 5, 7, 9'); await run.click();
    expect(await tool.innerText()).not.toMatch(/statistics\.|tools\.descriptive-statistics\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true });
  }
});

test('desktop/mobile light/dark and Arabic RTL with scientific notation', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).statistics;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        await tool.locator('#statistics-input').fill('-1e100; 0; 1e100');
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('statistics-range')).toHaveText('2e+100');
        await expect(tool.getByTestId('statistics-mean')).toHaveText('0');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}.png`), fullPage: true });
      }
    }
  }
});
