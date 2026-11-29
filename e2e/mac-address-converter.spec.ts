import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'mac-address-converter', path = `/tools/${id}`;
const messagesFor = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/mac-additions/${locale}.json`, 'utf8'));
const invalid = [
  ['', 'empty'], ['00:1a-2b:3c:4d:5e', 'syntax'], ['0:1a:2b:3c:4d:5e', 'syntax'],
  ['00:1a:2b:3c:4d', 'syntax'], ['00:1a:2b:3c:4d:5g', 'syntax'],
  ['00 1a 2b 3c 4d 5e', 'syntax'], ['００１ａ２ｂ３ｃ４ｄ５ｅ', 'syntax'],
  ['021a:2bff:fe3c:4d5e', 'syntax'], ['001a2b3c4d5e'.padEnd(101), 'inputLimit'],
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

test('discovery, keyboard, formats, flags, clipboard, downloads, favorites and recent history', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('hardware address');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#mac-input');
  const output = tool.getByLabel('Formatted address'), format = tool.getByLabel('Output format');
  const run = tool.getByRole('button', { name: 'Convert', exact: true });
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toHaveValue('00:1A:2B:3C:4D:5E'); await expect(input).toBeFocused();
  await page.keyboard.press('Control+Enter'); await expect(output).toHaveValue('00:1a:2b:3c:4d:5e');
  await expect(tool.getByText('Unicast (individual)', { exact: true })).toBeVisible();
  for (const [key, value] of [['colon', '00:1a:2b:3c:4d:5e'], ['hyphen', '00-1a-2b-3c-4d-5e'], ['dotted', '001a.2b3c.4d5e'], ['plain', '001a2b3c4d5e'], ['eui64', '021a:2bff:fe3c:4d5e']]) {
    await format.selectOption(key); await expect(output).toHaveValue(value);
    await tool.getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(tool.getByRole('status')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
    const pending = page.waitForEvent('download');
    await tool.getByRole('button', { name: 'Download', exact: true }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe(key === 'eui64' ? 'modified-eui64.txt' : 'mac-address.txt');
    expect(readFileSync((await download.path())!, 'utf8')).toBe(value);
  }
  await tool.getByLabel('Letter case').selectOption('upper');
  await expect(output).toHaveValue('021A:2BFF:FE3C:4D5E'); await expect(tool.getByRole('status')).toBeEmpty();
  await format.selectOption('colon');
  for (const value of ['001A2B3C4D5E', '001a.2b3c.4d5e', '00-1a-2b-3c-4d-5e', '001a2b3c4d5e'.padEnd(100)]) {
    await input.fill(value); await run.click(); await expect(output).toHaveValue('00:1A:2B:3C:4D:5E');
  }
  for (const [value, addressType, administration, special] of [
    ['000000000000', 'Unicast (individual)', 'Globally administered (U/L = 0)', 'All-zero address'],
    ['FFFFFFFFFFFF', 'Multicast (group)', 'Locally administered (U/L = 1)', 'Broadcast address'],
    ['020000000001', 'Unicast (individual)', 'Locally administered (U/L = 1)', 'Neither all-zero nor broadcast'],
    ['01005e000001', 'Multicast (group)', 'Globally administered (U/L = 0)', 'Neither all-zero nor broadcast'],
  ]) {
    await input.fill(value); await run.click();
    for (const text of [addressType, administration, special]) await expect(tool.getByText(text, { exact: true })).toBeVisible();
  }
  await page.screenshot({ path: info.outputPath('en-desktop-flags.png'), fullPage: true });
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(output).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('EUI48'); await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press('Enter'); await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile locales: translated discovery, every format, invalid input, SEO and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = messagesFor(locale), labels = messages.mac, meta = messages.tools[id];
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#mac-input');
    const run = tool.getByRole('button', { name: labels.run, exact: true });
    const output = tool.getByLabel(labels.output, { exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(labels.input);
    await expect(tool.locator('#mac-hint bdi[dir="ltr"]')).toHaveText(['00:1A:2B:3C:4D:5E', '00-1A-2B-3C-4D-5E', '001A.2B3C.4D5E', '001A2B3C4D5E']);
    await input.fill('00:1A:2B:3C:4D:5E'); await run.click();
    for (const [key, value] of [['colon', '00:1a:2b:3c:4d:5e'], ['hyphen', '00-1a-2b-3c-4d-5e'], ['dotted', '001a.2b3c.4d5e'], ['plain', '001a2b3c4d5e'], ['eui64', '021a:2bff:fe3c:4d5e']]) {
      await tool.getByLabel(labels.format, { exact: true }).selectOption(key); await expect(output).toHaveValue(value);
    }
    for (const [value, code] of invalid) {
      await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(labels.errors[code]);
      await expect(input).toHaveAttribute('aria-invalid', 'true'); await expect(input).toBeFocused();
      await expect(input).toHaveAttribute('aria-describedby', 'mac-hint mac-error'); await expect(output).toHaveCount(0);
    }
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true });
    await input.fill('020000000001'); await run.click(); await expect(output).toHaveValue('0000:00ff:fe00:0001');
    for (const key of ['unicast', 'local', 'ordinary']) await expect(tool.getByText(labels[key], { exact: true })).toBeVisible();
    await expect(tool.getByRole('alert')).toHaveCount(0); await expect(input).toHaveAttribute('dir', 'ltr');
    expect(await tool.innerText()).not.toMatch(/mac\.|tools\.mac-address-converter\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true });
  }
});

test('desktop and mobile in light/dark themes and Arabic RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const labels = messagesFor(locale).mac;
    const themeLabels = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    const tool = page.locator(`[data-tool="${id}"]`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: themeLabels[theme], exact: true }).click();
        await expect(page.getByRole('menu')).toBeHidden(); await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
        await tool.getByLabel(labels.input, { exact: true }).fill('ff:ff:ff:ff:ff:ff');
        await tool.getByRole('button', { name: labels.run, exact: true }).click();
        await expect(tool.getByLabel(labels.output)).toHaveValue('ff:ff:ff:ff:ff:ff');
        await expect(tool.getByText(labels.broadcast, { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${theme}-${width}.png`), fullPage: true });
      }
    }
  }
});
