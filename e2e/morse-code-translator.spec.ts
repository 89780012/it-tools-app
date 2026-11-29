import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'morse-code-translator', path = `/tools/${id}`;
const textExample = 'SOS / HELP 123?';
const codeExample = '... --- ... / -..-. / .... . .-.. .--. / .---- ..--- ...-- ..--..';
const messagesFor = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/morse-additions/${locale}.json`, 'utf8'));
const invalid: [string, string, string, number?, string?][] = [
  ['encode', '', 'empty'], ['encode', 'A😀', 'character', 2, 'U+1F600'],
  ['encode', 'ß', 'character', 1, 'U+00DF'], ['encode', '中', 'character', 1, 'U+4E2D'],
  ['decode', '......', 'token', 1], ['decode', '.../...', 'token', 1], ['decode', '—', 'token', 1],
  ['decode', '/ ...', 'separator', 1], ['decode', '... /', 'separator', 2], ['decode', '... / / ---', 'separator', 3],
  ['encode', 'a'.repeat(50_001), 'inputLimit'], ['decode', '.'.padEnd(50_001, ' '), 'inputLimit'],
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

test('discovery, keyboard conversion, exports, reference, boundaries, favorites and history', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('telegraph');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#morse-input');
  const direction = tool.getByLabel('Conversion direction'), run = tool.getByRole('button', { name: 'Convert', exact: true });
  const output = tool.getByLabel('Conversion result');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toHaveValue(textExample); await expect(input).toBeFocused();
  await page.keyboard.press('Control+Enter'); await expect(output).toHaveValue(codeExample);
  await expect(tool.getByTestId('morse-counts')).toHaveText('Characters: 12 · Words: 4');
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(codeExample);
  let pending = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).click();
  let download = await pending;
  expect(download.suggestedFilename()).toBe('morse-code.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(codeExample);
  await direction.selectOption('decode'); await expect(output).toHaveCount(0);
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toHaveValue(codeExample); await run.click(); await expect(output).toHaveValue(textExample);
  pending = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download', exact: true }).click();
  download = await pending; expect(download.suggestedFilename()).toBe('decoded-text.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(textExample);
  for (const [value, expected] of [['...\n---\t... / -..-.', 'SOS /'], ['.- --.. / ----- ----.', 'AZ 09']]) {
    await input.fill(value); await expect(output).toHaveCount(0); await run.click(); await expect(output).toHaveValue(expected);
    await expect(tool.getByRole('status')).toBeEmpty();
  }
  await tool.getByText('Supported characters and Morse reference', { exact: true }).focus(); await page.keyboard.press('Enter');
  await expect(tool.locator('details')).toHaveAttribute('open', ''); await expect(tool.locator('details dt')).toHaveCount(49);
  await expect(tool.locator('details dd').filter({ hasText: /^\.\.--\.\.$/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('en-desktop-reference.png'), fullPage: true });
  await direction.selectOption('encode'); const started = Date.now();
  await input.fill('?'.repeat(50_000)); await run.click();
  const result = await output.inputValue(); expect(result.length).toBe(349_999);
  expect(result).toBe(Array(50_000).fill('..--..').join(' '));
  await info.attach('boundary-metrics.json', { body: JSON.stringify({ interactionMilliseconds: Date.now() - started, inputUnits: 50_000, outputUnits: result.length }), contentType: 'application/json' });
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(output).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('dots dashes'); await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press('Enter'); await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile languages: localized search, both directions, all errors, SEO and RTL', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = messagesFor(locale), labels = messages.morse, meta = messages.tools[id];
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#morse-input');
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    const direction = tool.getByLabel(labels.mode, { exact: true });
    const run = tool.getByRole('button', { name: labels.run, exact: true });
    const output = tool.getByLabel(labels.output, { exact: true });
    await expect(input).toHaveAccessibleName(labels.textInput);
    await input.fill('sos'); await run.click(); await expect(output).toHaveValue('... --- ...');
    await direction.selectOption('decode'); await expect(input).toHaveAccessibleName(labels.codeInput); await expect(output).toHaveCount(0);
    await input.fill(codeExample); await run.click(); await expect(output).toHaveValue(textExample);
    for (const [mode, value, code, index = 0, point = ''] of invalid) {
      await direction.selectOption(mode); await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(labels.errors[code].replace('{index}', String(index)).replace('{point}', point));
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', 'morse-hint morse-error'); await expect(output).toHaveCount(0);
    }
    if (locale === 'ar') await page.screenshot({ path: info.outputPath('ar-mobile-error.png'), fullPage: true });
    await direction.selectOption('encode'); await input.fill(textExample); await run.click(); await expect(output).toHaveValue(codeExample);
    await expect(tool.getByRole('alert')).toHaveCount(0); await expect(input).toHaveAttribute('dir', 'ltr');
    expect(await tool.innerText()).not.toMatch(/morse\.|tools\.morse-code-translator\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`), fullPage: true });
  }
});

test('desktop/mobile, light/dark, expanded reference and Arabic RTL', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const labels = messagesFor(locale).morse;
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
        await tool.getByLabel(labels.textInput).fill(textExample);
        await tool.getByRole('button', { name: labels.run, exact: true }).click();
        await expect(tool.getByLabel(labels.output)).toHaveValue(codeExample);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${theme}-${width}.png`), fullPage: true });
      }
    }
  }
});
