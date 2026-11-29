import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'coordinate-distance-calculator', path = `/tools/${id}`;
const messagesFor = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/coordinate-distance-additions/${locale}.json`, 'utf8'));
let errors: string[], requests: string[];
test.beforeEach(async ({ page, baseURL }) => {
  errors = []; requests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(baseURL!).origin && !url.pathname.startsWith('/api/')) return route.continue();
    if (!['https://analytics.ahrefs.com/analytics.js', 'https://www.googletagmanager.com/gtag/js?id=G-8Q613219YV'].includes(url.href)) requests.push(url.href);
    return route.abort();
  });
});
test.afterEach(() => { expect(errors).toEqual([]); expect(requests).toEqual([]); });

test('discovery, keyboard, known route, swap, copy, download and saved catalog views', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('great circle');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  const tool = page.locator(`[data-tool="${id}"]`);
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(tool.locator('#distance-latitudeA')).toBeFocused();
  await page.keyboard.press('Tab'); await expect(tool.locator('#distance-longitudeA')).toBeFocused();
  await page.keyboard.press('Control+Enter');
  await expect(tool.getByTestId('distance-kilometers')).toHaveText('5570.230');
  await expect(tool.getByTestId('distance-bearingAB')).toHaveText('288.329702');
  await tool.locator('summary').click();
  const output = tool.getByTestId('tool-output');
  const summary = await output.inputValue();
  expect(summary).toContain('Latitude A (°): 51.5074');
  expect(summary).toContain('Distance (km): 5570.230');
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(summary);
  const pending = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('coordinate-distance.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(summary);
  await page.screenshot({ path: info.outputPath('en-desktop-summary.png'), fullPage: true });
  const reverseBearing = await tool.getByTestId('distance-bearingBA').innerText();
  await tool.getByRole('button', { name: 'Swap points', exact: true }).click();
  await expect(output).toHaveCount(0); await expect(tool.locator('#distance-latitudeA')).toHaveValue('40.7128');
  await page.keyboard.press('Control+Enter');
  await expect(tool.getByTestId('distance-kilometers')).toHaveText('5570.230');
  await expect(tool.getByTestId('distance-bearingAB')).toHaveText(reverseBearing);
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(output).toHaveCount(0); await expect(tool.locator('#distance-latitudeA')).toBeFocused();
  for (const field of ['latitudeA', 'longitudeA', 'latitudeB', 'longitudeB']) await expect(tool.locator(`#distance-${field}`)).toHaveValue('');
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('spherical midpoint');
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile languages: localized discovery, valid calculation, errors, SEO and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = messagesFor(locale), labels = messages.coordinateDistance, meta = messages.tools[id];
    const prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: labels.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    for (const field of ['latitudeA', 'longitudeA', 'latitudeB', 'longitudeB']) {
      await expect(tool.locator(`#distance-${field}`)).toHaveAccessibleName(labels[field]);
      await tool.locator(`#distance-${field}`).fill(field === 'longitudeB' ? '90' : '0');
    }
    await run.click(); await expect(tool.getByTestId('distance-kilometers')).toHaveText('10007.557');
    await expect(tool.getByTestId('distance-bearingAB')).toHaveText('90.000000');
    for (const [field, value, code, restore] of [
      ['latitudeA', '', 'latitude', '0'], ['longitudeA', '181', 'longitude', '0'],
      ['latitudeB', '-91', 'latitude', '0'], ['longitudeB', '180.00000000000000001', 'longitude', '90'],
      ['latitudeA', '1e1', 'latitude', '0'], ['longitudeB', '0'.padEnd(101), 'inputLimit', '90'],
    ]) {
      const input = tool.locator(`#distance-${field}`); await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(labels.errors[code]);
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', 'distance-hint distance-error');
      await expect(tool.getByTestId('distance-kilometers')).toHaveCount(0);
      if (locale === 'ar' && code === 'inputLimit') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true });
      await input.fill(restore); await expect(tool.getByRole('alert')).toHaveCount(0);
    }
    await run.click(); await expect(tool.getByTestId('distance-kilometers')).toHaveText('10007.557');
    await tool.locator('summary').click();
    expect(await tool.getByTestId('tool-output').inputValue()).toContain(`${labels.midLongitude}: 45.000000`);
    expect(await tool.innerText()).not.toMatch(/coordinateDistance\.|tools\.coordinate-distance-calculator\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-result.png`), fullPage: true });
  }
});

test('degenerate geometry, date line, desktop/mobile themes and Arabic RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const labels = messagesFor(locale).coordinateDistance;
    const themes = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: labels.run, exact: true });
    const fill = async (a: string, b: string, c: string, d: string) => {
      for (const [field, value] of Object.entries({ latitudeA: a, longitudeA: b, latitudeB: c, longitudeB: d })) await tool.locator(`#distance-${field}`).fill(value);
      await run.click();
    };
    await fill('0', '0', '0', '180');
    await expect(tool.getByTestId('distance-midLatitude')).toHaveText(labels.unavailable);
    await expect(tool.getByTestId('distance-bearingAB')).toHaveText(labels.unavailable);
    await expect(tool.getByTestId('distance-kilometers')).toHaveText('20015.114');
    await fill('90', '-180', '90', '180');
    await expect(tool.getByTestId('distance-kilometers')).toHaveText('0.000');
    await expect(tool.getByTestId('distance-midLongitude')).toHaveText('0.000000');
    await expect(tool.getByTestId('distance-bearingBA')).toHaveText(labels.unavailable);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: themes[theme], exact: true }).click();
        await expect(page.getByRole('menu')).toBeHidden();
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
        await fill('0', '179', '0', '-179');
        await expect(tool.getByTestId('distance-kilometers')).toHaveText('222.390');
        await expect(tool.getByTestId('distance-midLongitude')).toHaveText('-180.000000');
        await expect(tool.locator('#distance-longitudeB')).toHaveAttribute('dir', 'ltr');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${theme}-${width}.png`), fullPage: true });
      }
    }
  }
});
