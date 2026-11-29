import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'isbn-converter', path = `/tools/${id}`;
const example = '0-8044-2957-X';
const messagesFor = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/isbn-additions/${locale}.json`, 'utf8'));
const invalid: [string, string, string?][] = [
  ['', 'empty'], ['a', 'characters'], ['03X6406152', 'characters'], ['978030640615X', 'characters'],
  ['123', 'length'], ['978030640615', 'length'], ['9770306406158', 'prefix'],
  ['0306406153', 'checksum', '2'], ['0804429570', 'checksum', 'X'], ['9791090636070', 'checksum', '1'], ['1'.repeat(101), 'inputLimit'],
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

test('search, keyboard validation, checksums, conversion, export, favorites and history', async ({ page }, info) => {
  await page.goto('/');
  await page.getByTestId('tool-search').fill('book number');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`);
  const input = tool.getByLabel('ISBN book number');
  const run = tool.getByRole('button', { name: 'Validate and convert', exact: true });
  const output = tool.getByLabel('Validation summary');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toHaveValue(example); await expect(input).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tool.getByTestId('isbn-isbn10')).toHaveText('080442957X');
  await expect(tool.getByTestId('isbn-isbn13')).toHaveText('9780804429573');
  const summary = 'Format and checksum are valid\nInput format: ISBN-10\nNormalized ISBN: 080442957X\nCheck digit: X\nISBN-10: 080442957X\nISBN-13: 9780804429573';
  await expect(output).toHaveValue(summary);
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(summary);
  const downloading = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('isbn.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(summary);
  for (const [value, isbn10, isbn13] of [
    ['978-0-306-40615-7', '0306406152', '9780306406157'],
    ['0 8044 2957 x', '080442957X', '9780804429573'],
    ['0000000000', '0000000000', '9780000000002'],
    ['9791090636071', 'Not available', '9791090636071'],
  ]) {
    await input.fill(value); await expect(output).toHaveCount(0); await run.click();
    await expect(tool.getByTestId('isbn-isbn10')).toHaveText(isbn10);
    await expect(tool.getByTestId('isbn-isbn13')).toHaveText(isbn13);
    await expect(tool.getByRole('status')).toBeEmpty();
  }
  await expect(tool.getByText(messagesFor('en').isbn.no10, { exact: true })).toBeVisible();
  const started = Date.now();
  await input.fill('0306406152'.padEnd(100, ' ')); await run.click();
  await expect(tool.getByTestId('isbn-normalized')).toHaveText('0306406152');
  await info.attach('boundary-metrics.json', { body: JSON.stringify({ interactionMilliseconds: Date.now() - started, inputUnits: 100 }), contentType: 'application/json' });
  const labels = messagesFor('en').isbn;
  for (const [value, code, expected = ''] of invalid) {
    await input.fill(value); await run.click();
    await expect(tool.getByRole('alert')).toHaveText(labels.errors[code].replace('{expected}', expected));
    await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAttribute('aria-describedby', 'isbn-hint isbn-error');
    await expect(output).toHaveCount(0);
  }
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(tool.getByRole('alert')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('ISBN'); await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press('Enter'); await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile languages: localized discovery, validation, errors, SEO and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = messagesFor(locale), labels = messages.isbn, meta = messages.tools[id];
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
    const tool = page.locator(`[data-tool="${id}"]`);
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    const input = tool.getByLabel(labels.input, { exact: true });
    const run = tool.getByRole('button', { name: labels.run, exact: true });
    const output = tool.getByLabel(labels.output, { exact: true });
    await input.fill(example); await run.click();
    await expect(tool.getByTestId('isbn-isbn13')).toHaveText('9780804429573');
    for (const [value, code, expected = ''] of invalid) {
      await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(labels.errors[code].replace('{expected}', expected));
      await expect(input).toBeFocused(); await expect(output).toHaveCount(0);
    }
    await input.fill('9791090636071'); await run.click();
    await expect(tool.getByTestId('isbn-isbn10')).toHaveText(labels.unavailable);
    await expect(tool.getByText(labels.no10, { exact: true })).toBeVisible();
    expect(await output.inputValue()).toContain(`ISBN-10: ${labels.unavailable}`);
    await input.fill(example); await run.click();
    await expect(tool.getByRole('alert')).toHaveCount(0); await expect(input).toHaveAttribute('dir', 'ltr');
    expect(await tool.innerText()).not.toMatch(/isbn\.|tools\.isbn-converter\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true });
  }
});

test('desktop and mobile, light and dark themes, Arabic RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const labels = messagesFor(locale).isbn;
    const themeLabels = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    const tool = page.locator(`[data-tool="${id}"]`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: themeLabels[theme], exact: true }).click();
        await expect(page.getByRole('menu')).toBeHidden();
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
        await tool.getByLabel(labels.input).fill(example);
        await tool.getByRole('button', { name: labels.run, exact: true }).click();
        await expect(tool.getByLabel(labels.output)).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${theme}-${width}.png`), fullPage: true });
      }
    }
  }
});
