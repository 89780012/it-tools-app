import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'roman-numeral-converter', path = `/tools/${id}`;
const messagesFor = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/roman-additions/${locale}.json`, 'utf8'));
const invalid = [
  ['encode', '', 'empty'], ['encode', '1.5', 'decimalSyntax'], ['encode', '١٢', 'decimalSyntax'],
  ['encode', '0', 'range'], ['encode', '4000', 'range'], ['encode', '0'.repeat(100) + '1', 'inputLimit'],
  ['decode', 'Ⅳ', 'romanSyntax'], ['decode', 'I V', 'romanSyntax'], ['decode', 'IIII', 'nonCanonical'],
  ['decode', 'IC', 'nonCanonical'], ['decode', 'MMMM', 'nonCanonical'], ['decode', 'I'.padEnd(101), 'inputLimit'],
];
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

test('search, keyboard, both examples, boundaries, copy, downloads, favorites and history', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('subtractive notation');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#roman-input');
  const mode = tool.getByLabel('Conversion direction'), run = tool.getByRole('button', { name: 'Convert', exact: true });
  const output = tool.getByLabel('Conversion result');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toHaveValue('1984'); await expect(input).toBeFocused();
  await page.keyboard.press('Control+Enter'); await expect(output).toHaveValue('MCMLXXXIV');
  await expect(tool.getByRole('table')).toHaveAccessibleName('Place-value breakdown');
  await expect(tool.getByRole('row')).toHaveCount(5);
  await expect(tool.getByRole('row', { name: 'Hundreds CM 900' })).toBeVisible();
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('MCMLXXXIV');
  let pending = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).click();
  let download = await pending;
  expect(download.suggestedFilename()).toBe('roman-numeral.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe('MCMLXXXIV');
  await mode.selectOption('decode'); await expect(output).toHaveCount(0);
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toHaveValue('MCMLXXXIV'); await run.click(); await expect(output).toHaveValue('1984');
  await expect(tool.getByRole('status')).toBeEmpty();
  pending = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).click();
  download = await pending; expect(download.suggestedFilename()).toBe('decimal-number.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe('1984');
  for (const [value, expected] of [['mmmcmxcix', '3999'], ['I'.padEnd(100), '1'], ['MMMDCCCLXXXVIII', '3888']]) {
    await input.fill(value); await run.click(); await expect(output).toHaveValue(expected);
  }
  await mode.selectOption('encode');
  for (const [value, expected] of [['1'.padStart(100, '0'), 'I'], ['3999', 'MMMCMXCIX'], ['3888', 'MMMDCCCLXXXVIII'], ['1010', 'MX']]) {
    await input.fill(value); await run.click(); await expect(output).toHaveValue(expected);
  }
  await expect(tool.getByRole('row')).toHaveCount(3);
  await tool.getByText('Symbols and subtractive pairs', { exact: true }).focus(); await page.keyboard.press('Enter');
  await expect(tool.locator('details')).toHaveAttribute('open', ''); await expect(tool.locator('details dt')).toHaveCount(7);
  await page.screenshot({ path: info.outputPath('en-desktop-breakdown.png'), fullPage: true });
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(output).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('Roman numeral'); await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press('Enter'); await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 languages on mobile: localized discovery, success, all errors, SEO and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = messagesFor(locale), labels = messages.roman, meta = messages.tools[id];
    const prefix = locale === 'en' ? '' : `/${locale}`;
    await page.goto(prefix || '/'); await page.getByTestId('tool-search').fill(meta.name);
    await page.getByTestId(`tool-card-${id}`).getByRole('link').click(); await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`));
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#roman-input');
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    const mode = tool.getByLabel(labels.mode, { exact: true });
    const run = tool.getByRole('button', { name: labels.run, exact: true });
    const output = tool.getByLabel(labels.output, { exact: true });
    await expect(input).toHaveAccessibleName(labels.decimalInput);
    await input.fill('944'); await run.click(); await expect(output).toHaveValue('CMXLIV');
    await mode.selectOption('decode'); await expect(input).toHaveAccessibleName(labels.romanInput); await expect(output).toHaveCount(0);
    await input.fill('mcmlxXXiv'); await run.click(); await expect(output).toHaveValue('1984');
    for (const [direction, value, code] of invalid) {
      await mode.selectOption(direction); await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(labels.errors[code]);
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', 'roman-hint roman-error'); await expect(output).toHaveCount(0);
    }
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true });
    await mode.selectOption('encode'); await input.fill('1984'); await run.click(); await expect(output).toHaveValue('MCMLXXXIV');
    await expect(tool.getByRole('table')).toHaveAccessibleName(labels.decomposition);
    await expect(tool.getByRole('rowheader')).toHaveText([labels.thousands, labels.hundreds, labels.tens, labels.ones]);
    await expect(tool.getByRole('alert')).toHaveCount(0); await expect(input).toHaveAttribute('dir', 'ltr');
    expect(await tool.innerText()).not.toMatch(/roman\.|tools\.roman-numeral-converter\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true });
  }
});

test('desktop/mobile, light/dark, expanded reference and Arabic RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const labels = messagesFor(locale).roman;
    const themeLabels = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    const tool = page.locator(`[data-tool="${id}"]`);
    await tool.getByText(labels.reference, { exact: true }).click();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: themeLabels[theme], exact: true }).click();
        await expect(page.getByRole('menu')).toBeHidden(); await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
        await tool.getByLabel(labels.decimalInput).fill('3888');
        await tool.getByRole('button', { name: labels.run, exact: true }).click();
        await expect(tool.getByLabel(labels.output)).toHaveValue('MMMDCCCLXXXVIII');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${theme}-${width}.png`), fullPage: true });
      }
    }
  }
});
