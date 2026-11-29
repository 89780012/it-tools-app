import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'truth-table-generator', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/truth-table-additions/${locale}.json`, 'utf8'));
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

test('discovery, keyboard, example, CSV clipboard/download, clear and saved tools', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('tautology');
  const card = page.getByTestId(`tool-card-${id}`); await expect(card).toBeVisible();
  await card.getByRole('button').click(); await card.getByRole('link').click();
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#truth-expression');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click(); await expect(input).toBeFocused();
  await tool.getByRole('button', { name: 'Generate truth table', exact: true }).focus(); await page.keyboard.press('Enter');
  await expect(tool.getByTestId('truth-classification')).toHaveText(messages('en').truthTable.tautology);
  await expect(tool.locator('tbody tr')).toHaveCount(4);
  await input.fill('A ^ B'); await expect(tool.getByTestId('truth-classification')).toHaveCount(0);
  await tool.getByRole('button', { name: 'Generate truth table', exact: true }).click();
  const summary = tool.locator('summary'); await summary.focus(); await page.keyboard.press('Enter');
  const csv = await tool.getByTestId('tool-output').inputValue();
  expect(csv).toBe('"A","B","Result"\n0,0,0\n0,1,1\n1,0,1\n1,1,0'); // Textarea normalizes CRLF.
  await tool.getByRole('button', { name: 'Copy', exact: true }).click(); await expect(tool.getByRole('status')).toHaveText('Copied');
  const raw = '"A","B","Result"\r\n0,0,0\r\n0,1,1\r\n1,0,1\r\n1,1,0';
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(csv);
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('truth-table.csv');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(raw);
  await page.screenshot({ path: info.outputPath('en-desktop-csv.png'), fullPage: true });
  await tool.getByRole('button', { name: 'Clear', exact: true }).click(); await expect(input).toHaveValue(''); await expect(input).toBeFocused();
  await expect(tool.getByTestId('truth-classification')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('boolean logic'); await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 languages: mobile discovery, SEO, success, constants and all input errors', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.truthTable, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#truth-expression');
    const run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.expression); await expect(input).toHaveAttribute('dir', 'ltr');
    for (const key of ['hint', 'operators', 'precedence', 'limits']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible();
    await expect(tool.getByText(t.operators, { exact: true }).locator('bdi').filter({ hasText: /^->$/ })).toHaveAttribute('dir', 'ltr');
    await input.fill('(A -> B) <-> (!B -> !A)'); await run.click();
    await expect(tool.getByTestId('truth-classification')).toHaveText(t.tautology);
    await expect(tool.locator('tbody tr')).toHaveCount(4);
    await expect(tool.getByTestId('truth-counts')).toHaveText('4 / 4');
    await expect(tool.getByTestId('truth-counts')).toHaveAttribute('dir', 'ltr');
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    await input.fill('A & !A'); await run.click(); await expect(tool.getByTestId('truth-classification')).toHaveText(t.contradiction);
    await input.fill('A ^ B'); await run.click(); await expect(tool.getByTestId('truth-classification')).toHaveText(t.contingency);
    await input.fill('true'); await run.click(); await expect(tool.locator('tbody tr')).toHaveCount(1);
    await expect(tool.getByRole('columnheader')).toHaveText(t.value);
    await tool.locator('summary').click(); await expect(tool.getByTestId('tool-output')).toHaveValue(`"${t.value}"\n1`);
    for (const [value, code] of [
      ['', 'empty'], ['A + B', 'syntax'], ['x'.repeat(1001), 'length'],
      ['A | B | C | D | E | F | G', 'variables'], ['!'.repeat(33) + 'A', 'complexity'],
    ]) {
      await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{position}', '3'));
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(tool.getByTestId('truth-classification')).toHaveCount(0);
    }
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
    await input.fill('A'); await expect(tool.getByRole('alert')).toHaveCount(0); await expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(await tool.innerText()).not.toMatch(/truthTable\.|tools\.truth-table-generator\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('desktop/mobile, light/dark, RTL, 64 rows and keyboard scrolling', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).truthTable;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        await tool.locator('#truth-expression').fill('Alpha | Bravo | Charlie | Delta | Echo | Foxtrot');
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.locator('tbody tr')).toHaveCount(64);
        await expect(tool.getByTestId('truth-counts')).toHaveText('63 / 64');
        await expect(tool.getByTestId('truth-counts')).toHaveAttribute('dir', 'ltr');
        const region = tool.getByRole('region', { name: t.table });
        await expect(region).toHaveAccessibleName(t.table); await region.focus();
        await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight');
        await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        expect(await region.evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(384);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}-large.png`), fullPage: true });
      }
    }
  }
});
