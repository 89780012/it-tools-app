import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'chinese-remainder-calculator', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/chinese-remainder-additions/${locale}.json`, 'utf8'));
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

test('discovery, keyboard, exact solution, real clipboard/download and saved entries', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('simultaneous congruences');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#crt-input');
  const run = tool.getByRole('button', { name: 'Solve system', exact: true });
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toBeFocused(); await page.keyboard.press('Tab'); await expect(run).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tool.getByTestId('crt-solution')).toHaveText('23');
  await expect(tool.getByTestId('crt-period')).toHaveText('105');
  await expect(tool.getByTestId('crt-rows')).toContainText('r mod 3 = 2 ✓');
  await tool.locator('summary').click();
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(JSON.parse(report)).toMatchObject({ solution: '23', period: '105', conflict: null });
  await tool.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('chinese-remainder.json');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await input.fill('0,4\n3,6'); await expect(tool.getByTestId('tool-output')).toHaveCount(0); await run.click();
  await expect(tool.getByTestId('crt-solution')).toHaveCount(0);
  await expect(tool.getByTestId('crt-status')).toHaveText(messages('en').crt.absent);
  await expect(tool.getByTestId('crt-conflict')).toContainText('Δ mod gcd = 1 ≠ 0');
  await tool.locator('summary').click();
  expect(JSON.parse(await tool.getByTestId('tool-output').inputValue()).conflict).toMatchObject({ line: 2, gcd: '2' });
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(tool.getByTestId('crt-status')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('CRT');
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 languages on mobile: localized search, solution/conflict/errors and SEO', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.crt, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#crt-input');
    const run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.input); await expect(input).toHaveAttribute('dir', 'ltr');
    await expect(tool.locator('#crt-hint')).toHaveText(t.hint);
    await expect(tool.getByText(t.help, { exact: true })).toBeVisible();
    await expect(tool.getByText(t.scope, { exact: true })).toBeVisible();
    await input.fill('-4,6\n8,9'); await run.click();
    await expect(tool.getByTestId('crt-solution')).toHaveText('8');
    await expect(tool.getByTestId('crt-period')).toHaveText('18');
    await expect(tool.getByTestId('crt-status')).toHaveText(t.exists);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    await input.fill('0,4\n3,6'); await run.click();
    await expect(tool.getByTestId('crt-status')).toHaveText(t.absent);
    await expect(tool.getByTestId('crt-conflict')).toContainText(t.conflict.replace('{line}', '2'));
    await expect(tool.getByTestId('crt-solution')).toHaveCount(0);
    await expect(tool.getByRole('alert')).toHaveCount(0);
    for (const [value, code, line] of [
      ['', 'empty', 0], ['1,2\nbad', 'syntax', 2], ['1,1', 'modulus', 1],
      [`${'1'.repeat(101)},2`, 'digitLimit', 1], [Array(21).fill('1,2').join('\n'), 'rowLimit', 0], ['x'.repeat(8193), 'inputLimit', 0],
    ] as const) {
      await input.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code].replace('{line}', String(line)));
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(input).toHaveAttribute('aria-describedby', 'crt-hint crt-error');
      await expect(tool.getByTestId('crt-status')).toHaveCount(0);
      await input.fill('1,2'); await expect(tool.getByRole('alert')).toHaveCount(0);
    }
    await input.fill('1,2\nbad'); await run.click();
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
    await input.fill('1,2'); await run.click(); await expect(tool.getByTestId('crt-solution')).toHaveText('1');
    expect(await tool.innerText()).not.toMatch(/crt\.|tools\.chinese-remainder-calculator\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('desktop/mobile light/dark, RTL and maximum equation count with long exact period', async ({ page }, info) => {
  // Twenty consecutive moduli near 10^99 give a long exact period and solution.
  const moduli = Array.from({ length: 20 }, (_, i) => 10n ** 99n - BigInt(i));
  const gcd = (a: bigint, b: bigint): bigint => b ? gcd(b, a % b) : a;
  const period = moduli.reduce((a, b) => a / gcd(a, b) * b, 1n);
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).crt;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#crt-input');
        await input.fill(moduli.map(m => `-1, ${m}`).join('\n'));
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('crt-period')).toHaveText(String(period));
        await expect(tool.getByTestId('crt-solution')).toHaveText(String(period - 1n));
        await expect(tool.getByTestId('crt-rows').locator('li')).toHaveCount(20);
        for (const [selector, maximum] of [['#crt-input', 256], ['[data-testid="crt-rows"]', 320], ['[data-testid="crt-period"]', 160]] as const) {
          expect(await tool.locator(selector).evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(maximum);
        }
        const list = tool.getByTestId('crt-rows');
        await list.focus(); await list.press('End'); await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        await list.evaluate(el => { el.scrollTop = 0; });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}-large.png`), fullPage: true });
      }
    }
  }
});
