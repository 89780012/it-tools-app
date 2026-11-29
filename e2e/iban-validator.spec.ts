import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'iban-validator', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/iban-additions/${locale}.json`, 'utf8'));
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

test('search, keyboard, validation, report copy/download and saved catalog access', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('international bank account');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#iban-input');
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toBeFocused(); await page.keyboard.press('Tab');
  await expect(tool.getByRole('button', { name: 'Validate', exact: true })).toBeFocused();
  await input.focus(); await page.keyboard.press('Enter');
  await expect(tool.getByTestId('iban-valid')).toBeVisible();
  await expect(tool.getByTestId('iban-grouped')).toHaveText('GB82 WEST 1234 5698 7654 32');
  await tool.getByText('Copyable report', { exact: true }).first().click();
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(report).toContain('Expected check digits: 82');
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('iban-report.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await input.fill('GB83WEST12345698765432'); await expect(tool.getByTestId('tool-output')).toHaveCount(0);
  await input.press('Enter'); await expect(tool.getByRole('alert')).toHaveText(messages('en').iban.invalid);
  await expect(input).toBeFocused(); await expect(tool.getByTestId('iban-valid')).toHaveCount(0);
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused();
  await expect(tool.getByTestId('tool-output')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  // Tool inputs must never be written to persistent preferences.
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('WEST');
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('MOD97');
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile languages: discovery, valid/invalid inputs, localized SEO and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.iban, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#iban-input'), run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.input); await expect(input).toHaveAttribute('dir', 'ltr');
    await input.fill('gb82 west 1234 5698 7654 32'); await run.click();
    await expect(tool.getByTestId('iban-valid')).toHaveText(t.valid);
    await expect(tool.getByTestId('iban-compact')).toHaveText('GB82WEST12345698765432');
    for (const [value, code] of [
      ['', 'empty'], ['GB82-WEST12345698765432', 'syntax'], ['US82WEST12345698765432', 'country'],
      ['GB82WEST1234569876543', 'length'], ['x'.repeat(201), 'inputLimit'], ['GB83WEST12345698765432', 'checksum'],
    ]) {
      await input.fill(value); await run.click();
      const error = code === 'checksum' ? t.invalid : t.errors[code].replace('{expected}', '22').replace('{actual}', '21');
      await expect(tool.getByRole('alert')).toHaveText(error);
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', 'iban-hint iban-error');
      await expect(tool.getByTestId('iban-valid')).toHaveCount(0);
      if (locale === 'ar' && code === 'checksum') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true });
      await input.fill('GB82WEST12345698765432'); await expect(tool.getByRole('alert')).toHaveCount(0);
    }
    await run.click(); await expect(tool.getByTestId('iban-valid')).toBeVisible();
    expect(await tool.innerText()).not.toMatch(/iban\.|tools\.iban-validator\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
  }
});

test('desktop/mobile, light/dark and Arabic RTL: long values, coverage and failed checksums', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).iban;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        await tool.locator('#iban-input').fill('LC55HEMM000100010012001200023015');
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('iban-valid')).toBeVisible();
        await tool.locator('summary').first().click();
        await expect(tool.getByText(t.registry, { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}.png`), fullPage: true });
        await tool.locator('summary').first().click();
      }
    }
  }
});
