import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'geohash-converter', path = `/tools/${id}`;
const messagesFor = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/geohash-additions/${locale}.json`, 'utf8'));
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

test('discovery, keyboard, bounds, copy, downloads, favorites and recent history', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('spatial grid');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), output = tool.getByTestId('tool-output').first();
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(tool.locator('#geohash-latitude')).toBeFocused();
  await page.keyboard.press('Control+Enter'); await expect(output).toHaveValue('ezs42');
  for (const [key, value] of [['latitude', '42.60498046875'], ['longitude', '-5.60302734375'], ['south', '42.5830078125'], ['north', '42.626953125'], ['west', '-5.625'], ['east', '-5.5810546875']]) {
    await expect(tool.getByTestId(`cell-${key}`)).toHaveText(value);
  }
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status').first()).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ezs42');
  let pending = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).click();
  let download = await pending; expect(download.suggestedFilename()).toBe('geohash.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe('ezs42');
  await tool.locator('summary').click();
  const geojson = tool.getByTestId('tool-output').last();
  const expected = {
    type: 'Feature', bbox: [-5.625, 42.5830078125, -5.5810546875, 42.626953125],
    properties: { geohash: 'ezs42', center: [-5.60302734375, 42.60498046875] },
    geometry: { type: 'Polygon', coordinates: [[[-5.625, 42.5830078125], [-5.5810546875, 42.5830078125], [-5.5810546875, 42.626953125], [-5.625, 42.626953125], [-5.625, 42.5830078125]]] },
  };
  expect(JSON.parse(await geojson.inputValue())).toEqual(expected);
  await tool.getByRole('button', { name: 'Copy', exact: true }).last().click();
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))).toEqual(expected);
  pending = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).last().click();
  download = await pending; expect(download.suggestedFilename()).toBe('geohash-cell.geojson');
  expect(JSON.parse(readFileSync((await download.path())!, 'utf8'))).toEqual(expected);
  await page.screenshot({ path: info.outputPath('en-desktop-geojson.png'), fullPage: true });
  await tool.locator('#geohash-mode').selectOption('decode');
  await expect(output).toHaveCount(0); await tool.locator('#geohash-hash').fill('  EZS42  ');
  await tool.getByRole('button', { name: 'Convert', exact: true }).click(); await expect(output).toHaveValue('ezs42');
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(tool.locator('#geohash-hash')).toHaveValue(''); await expect(tool.locator('#geohash-hash')).toBeFocused();
  await expect(output).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('GeoJSON'); await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press('Enter'); await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile locales: discovery, both directions, invalid fields, metadata and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = messagesFor(locale), labels = messages.geohash, meta = messages.tools[id];
    const prefix = locale === 'en' ? '' : `/${locale}`;
    await page.goto(prefix || '/'); await page.getByTestId('tool-search').fill(meta.name);
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`));
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.toolkitpub.com${prefix}${path}`);
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12);
    for (const [selector, content] of [
      ['meta[name="description"]', meta.meta.description], ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title], ['meta[property="og:description"]', meta.meta.description],
      ['meta[name="twitter:title"]', meta.meta.title], ['meta[name="twitter:description"]', meta.meta.description],
    ]) await expect(page.locator(selector)).toHaveAttribute('content', content);
    const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: labels.run, exact: true });
    const output = tool.getByTestId('tool-output').first();
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(tool.locator('#geohash-latitude')).toHaveAccessibleName(labels.latitude);
    await tool.locator('#geohash-latitude').fill('42.6'); await tool.locator('#geohash-longitude').fill('-5.6');
    await tool.locator('#geohash-precision').fill('5'); await run.click(); await expect(output).toHaveValue('ezs42');
    for (const [field, value, code, restore] of [
      ['latitude', '91', 'latitude', '42.6'], ['longitude', '-181', 'longitude', '-5.6'],
      ['precision', '13', 'precision', '5'], ['latitude', '', 'latitude', '42.6'],
      ['latitude', '1e1', 'latitude', '42.6'], ['longitude', '0'.padEnd(101), 'inputLimit', '-5.6'],
    ]) {
      const input = tool.locator(`#geohash-${field}`); await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(labels.errors[code]); await expect(input).toBeFocused();
      await expect(input).toHaveAttribute('aria-invalid', 'true'); await expect(input).toHaveAttribute('aria-describedby', 'geohash-hint geohash-error');
      await expect(output).toHaveCount(0); await input.fill(restore); await expect(tool.getByRole('alert')).toHaveCount(0);
    }
    await run.click(); await expect(output).toHaveValue('ezs42');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-encode.png`), fullPage: true });
    await tool.locator('#geohash-mode').selectOption('decode');
    for (const value of ['', 'a', 'K', 'ez s42', 's'.repeat(13), 's'.padEnd(101)]) {
      const input = tool.locator('#geohash-hash'); await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(labels.errors[value.length > 100 ? 'inputLimit' : 'hash']);
      await expect(input).toBeFocused(); await expect(output).toHaveCount(0);
    }
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true });
    await tool.locator('#geohash-hash').fill('EZS42'); await run.click(); await expect(output).toHaveValue('ezs42');
    await expect(tool.locator('#geohash-hash')).toHaveAttribute('dir', 'ltr');
    await tool.locator('summary').click();
    await expect(tool.getByTestId('tool-output').last()).toHaveValue(/"geohash": "ezs42"/);
    expect(await tool.getByTestId('tool-output').last().evaluate(element => element.clientHeight <= 320 && element.scrollHeight > element.clientHeight)).toBe(true);
    expect(await tool.innerText()).not.toMatch(/geohash\.(?:errors|encodeHint|decodeHint)|tools\.geohash-converter\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-decode.png`), fullPage: true });
  }
});

test('world boundaries, reusable small coordinates, desktop/mobile themes and Arabic RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const labels = messagesFor(locale).geohash;
    const themes = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    const tool = page.locator(`[data-tool="${id}"]`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: themes[theme], exact: true }).click();
        await expect(page.getByRole('menu')).toBeHidden(); await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
        await tool.locator('#geohash-latitude').fill('90'); await tool.locator('#geohash-longitude').fill('180');
        await tool.locator('#geohash-precision').fill('12'); await tool.getByRole('button', { name: labels.run, exact: true }).click();
        await expect(tool.getByTestId('tool-output').first()).toHaveValue('zzzzzzzzzzzz');
        await expect(tool.getByTestId('cell-north')).toHaveText('90'); await expect(tool.getByTestId('cell-east')).toHaveText('180');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${theme}-${width}.png`), fullPage: true });
      }
    }
    await tool.locator('#geohash-latitude').fill('0'); await tool.locator('#geohash-longitude').fill('0');
    await tool.getByRole('button', { name: labels.run, exact: true }).click();
    const lat = await tool.getByTestId('cell-latitude').innerText(), lon = await tool.getByTestId('cell-longitude').innerText();
    expect(lat).not.toContain('e'); expect(lon).not.toContain('e');
    await tool.locator('#geohash-latitude').fill(lat); await tool.locator('#geohash-longitude').fill(lon);
    await tool.getByRole('button', { name: labels.run, exact: true }).click();
    await expect(tool.getByTestId('tool-output').first()).toHaveValue('s00000000000');
  }
});
