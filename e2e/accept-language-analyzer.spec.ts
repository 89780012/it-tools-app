import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'accept-language-analyzer', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/accept-language-additions/${locale}.json`, 'utf8'));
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

test('discovery, keyboard, stable weights, JSON copy/download, clear and catalog preferences', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('qvalue');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#language-header');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toBeFocused(); await page.keyboard.press('Tab');
  await expect(tool.getByRole('button', { name: 'Analyze', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tool.getByTestId('language-preferences').locator('li')).toHaveCount(5);
  await expect(tool.getByTestId('language-normalized')).toHaveText('Accept-Language: fr-ca, fr;q=0.9, en;q=0.8, de;q=0.8, *;q=0');
  await tool.locator('summary').click();
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(JSON.parse(report).preferences.at(-1)).toEqual({range: '*', quality: 0, position: 5, acceptable: false});
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('accept-language.json');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await input.fill('en;q=2'); await expect(tool.getByTestId('tool-output')).toHaveCount(0);
  await tool.getByRole('button', { name: 'Analyze', exact: true }).click();
  await expect(tool.getByRole('alert')).toBeVisible(); await expect(input).toBeFocused();
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(tool.getByRole('alert')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('qvalue');
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile languages: localized discovery, valid/error interactions, metadata and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.acceptLanguage, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#language-header');
    const run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.input); await expect(input).toHaveAttribute('dir', 'ltr');
    await input.fill('de;q=0.500, EN, *;q=0,fr;q=0.5'); await run.click();
    await expect(tool.getByTestId('language-normalized')).toHaveText('Accept-Language: en, de;q=0.5, fr;q=0.5, *;q=0');
    await expect(tool.getByTestId('language-preferences').locator('li').last()).toContainText(t.excluded);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    for (const [value, code] of [['', 'empty'], ['en_US', 'range'], ['en;q=0.1234', 'weight'], ['en\nfr', 'line'], ['x'.repeat(8193), 'length'], [Array(101).fill('en').join(','), 'count']]) {
      await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{item}', '1'));
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', 'language-hint language-error');
      await expect(tool.getByTestId('language-preferences')).toHaveCount(0);
      await input.fill('en'); await expect(tool.getByRole('alert')).toHaveCount(0);
    }
    await input.fill('en;q=2'); await run.click();
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
    expect(await tool.innerText()).not.toMatch(/acceptLanguage\.|tools\.accept-language-analyzer\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('desktop/mobile light/dark and Arabic RTL with 100 entries and long ranges', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).acceptLanguage;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        await tool.locator('#language-header').fill(Array(100).fill('abcdefgh-12345678-12345678-12345678;q=0.001').join(','));
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('language-preferences').locator('li')).toHaveCount(100);
        expect((await tool.locator('#language-header').boundingBox())!.height).toBeLessThanOrEqual(256);
        expect((await tool.getByTestId('language-preferences').boundingBox())!.height).toBeLessThanOrEqual(384);
        expect((await tool.getByTestId('language-normalized').boundingBox())!.height).toBeLessThanOrEqual(160);
        const list = tool.getByTestId('language-preferences');
        await list.focus(); await page.keyboard.press('End');
        await expect.poll(() => list.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
        await list.evaluate(element => { element.scrollTop = 0; });
        await tool.locator('#language-header').scrollIntoViewIfNeeded();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}-boundary.png`), fullPage: false });
      }
    }
  }
});
