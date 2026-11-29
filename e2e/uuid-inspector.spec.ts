import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'uuid-inspector', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/uuid-inspector-additions/${locale}.json`, 'utf8'));
const example = '1ec9414c-232a-6b00-b3c8-9f6bdeced846';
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

test('discovery, keyboard, exact fields, copy/download, clear, favorites and history', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('UUID timestamp');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#uuid-input');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(input).toHaveValue(example); await expect(input).toBeFocused();
  await page.keyboard.press('Tab'); await expect(tool.getByRole('button', { name: 'Inspect UUID', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tool.getByTestId('uuid-utc')).toHaveText('2022-02-22T19:22:22.0000000Z');
  await expect(tool.getByTestId('uuid-ticks')).toHaveText('138648505420000000');
  await expect(tool.getByTestId('uuid-sequence')).toHaveText('13256');
  await expect(tool.getByTestId('uuid-node')).toHaveText('9f:6b:de:ce:d8:46');
  await tool.locator('summary').focus(); await page.keyboard.press('Enter');
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(report).toContain(`Canonical UUID: ${example}`);
  expect(report).toContain('Unix milliseconds (floor): 1645557742000');
  await tool.getByRole('button', { name: 'Copy', exact: true }).click(); await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('uuid-report.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await input.fill('bad'); await expect(tool.getByTestId('uuid-result')).toHaveCount(0);
  await tool.getByRole('button', { name: 'Inspect UUID', exact: true }).click();
  await expect(tool.getByRole('alert')).toContainText(messages('en').uuidInspector.errors.format);
  await expect(input).toBeFocused();
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused(); await expect(tool.getByRole('alert')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('GUID decoder');
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 languages: mobile discovery, metadata, v7, specials, variants and all errors', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.uuidInspector, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#uuid-input'), run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.input); await expect(input).toHaveAttribute('dir', 'ltr');
    for (const key of ['hint','help','timeHelp','nodeHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible();
    await input.fill('URN:UUID:017F22E2-79B0-7CC3-98C4-DC0C0C07398F'); await input.press('Enter');
    await expect(tool.getByTestId('uuid-canonical')).toHaveText('017f22e2-79b0-7cc3-98c4-dc0c0c07398f');
    await expect(tool.getByTestId('uuid-version')).toHaveText(`7 — ${t.versions.v7}`);
    await expect(tool.getByTestId('uuid-utc')).toHaveText('2022-02-22T19:22:22.000Z');
    await expect(tool.getByTestId('uuid-unix')).toHaveText('1645557742000');
    await expect(tool.getByTestId('uuid-ticks')).toHaveCount(0);
    await tool.locator('summary').click();
    expect(await tool.getByTestId('tool-output').inputValue()).toContain(`${t.utc}: 2022-02-22T19:22:22.000Z`);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    for (const [value, kind] of [['00000000-0000-0000-0000-000000000000','nil'],['ffffffff-ffff-ffff-ffff-ffffffffffff','max']]) {
      await input.fill(value); await run.click();
      await expect(tool.getByTestId('uuid-kind')).toHaveText(t.kinds[kind]);
      await expect(tool.getByTestId('uuid-version')).toHaveText(t.notApplicable);
      await expect(tool.getByText(t.noTime, { exact: true })).toBeVisible();
    }
    for (const [value, variant] of [['017f22e2-79b0-7cc3-08c4-dc0c0c07398f','ncs'],['017f22e2-79b0-7cc3-c8c4-dc0c0c07398f','microsoft'],['017f22e2-79b0-7cc3-e8c4-dc0c0c07398f','reserved']]) {
      await input.fill(value); await run.click();
      await expect(tool.getByTestId('uuid-variant')).toHaveText(t.variants[variant]);
      await expect(tool.getByTestId('uuid-utc')).toHaveCount(0);
    }
    await input.fill('017f22e2-79b0-9cc3-98c4-dc0c0c07398f'); await run.click();
    await expect(tool.getByTestId('uuid-version')).toHaveText(`9 — ${t.versions.unknown}`);
    for (const [source, code] of [['x'.repeat(201),'limit'],['','empty'],['{urn:uuid:'+example+'}','format']]) {
      await input.fill(source); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(input).toBeFocused();
      await expect(input).toHaveAttribute('aria-invalid', 'true'); await expect(tool.getByTestId('uuid-result')).toHaveCount(0);
      if (code === 'format') await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
      await input.fill(example); await expect(tool.getByRole('alert')).toHaveCount(0); await expect(input).toHaveAttribute('aria-invalid','false');
    }
    expect(await tool.innerText()).not.toMatch(/uuidInspector\.|tools\.uuid-inspector\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('mobile/desktop light/dark and RTL preserve exact v1 submillisecond time', async ({ page }, info) => {
  for (const locale of ['en','ar']) {
    const t = messages(locale).uuidInspector;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390,1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light','dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        await tool.locator('#uuid-input').fill('13814001-1dd2-11b2-8000-000000000000');
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('uuid-utc')).toHaveText('1970-01-01T00:00:00.0000001Z');
        await expect(tool.getByTestId('uuid-unix')).toHaveText('0');
        await expect(tool.getByTestId('uuid-ticks').locator('..').locator('dt')).toHaveText(t.ticks);
        await tool.locator('summary').click();
        expect(await tool.getByTestId('tool-output').inputValue()).toContain('1970-01-01T00:00:00.0000001Z');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}.png`), fullPage: true });
      }
    }
  }
});
