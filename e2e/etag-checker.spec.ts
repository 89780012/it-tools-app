import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'etag-checker', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/etag-additions/${locale}.json`, 'utf8'));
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

test('discovery, keyboard, comparison, clipboard/download and saved tools', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('conditional request');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), current = tool.locator('#etag-current'), header = tool.locator('#etag-header');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click(); await expect(current).toBeFocused();
  await page.keyboard.press('Tab'); await expect(tool.locator('#etag-condition')).toBeFocused();
  await tool.getByRole('button', { name: 'Check condition', exact: true }).focus(); await page.keyboard.press('Enter');
  await expect(tool.getByTestId('etag-outcome')).toHaveText(messages('en').etag.notModified);
  await tool.locator('summary').click();
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(JSON.parse(report)).toMatchObject({ current: '"release-42"', matches: ['W/"release-42"'], status: 304, comparison: 'weak' });
  await tool.getByRole('button', { name: 'Copy', exact: true }).click(); await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('etag-report.json');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await tool.locator('#etag-condition').selectOption('if-match'); await expect(tool.getByTestId('etag-outcome')).toHaveCount(0);
  await tool.getByRole('button', { name: 'Check condition', exact: true }).click();
  await expect(tool.getByTestId('etag-outcome')).toHaveText(messages('en').etag.preconditionFailed);
  await header.fill('"release-42"'); await tool.getByRole('button', { name: 'Check condition', exact: true }).click();
  await expect(tool.getByTestId('etag-outcome')).toHaveText(messages('en').etag.proceed);
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(current).toHaveValue(''); await expect(header).toHaveValue(''); await expect(current).toBeFocused();
  await expect(tool.getByTestId('etag-outcome')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('ETag'); await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 languages: mobile discovery, SEO, success and all input errors', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.etag, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), current = tool.locator('#etag-current'), header = tool.locator('#etag-header');
    const run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(current).toHaveAccessibleName(t.current); await expect(header).toHaveAccessibleName(t.header);
    await expect(header).toHaveAttribute('dir', 'ltr');
    for (const key of ['hint', 'help', 'scope']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible();
    await current.fill('"a,b"'); await header.fill('"old", W/"a,b"'); await run.click();
    await expect(tool.getByTestId('etag-outcome')).toHaveText(t.notModified);
    await expect(tool.getByTestId('etag-comparison')).toHaveText(t.weak);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    await tool.locator('#etag-method').selectOption('OTHER'); await run.click();
    await expect(tool.getByTestId('etag-outcome')).toHaveText(t.preconditionFailed);
    await tool.locator('#etag-exists').uncheck(); await expect(current).toBeDisabled(); await header.fill('*'); await run.click();
    await expect(tool.getByTestId('etag-outcome')).toHaveText(t.proceed);
    await tool.locator('#etag-condition').selectOption('if-match'); await run.click();
    await expect(tool.getByTestId('etag-outcome')).toHaveText(t.preconditionFailed);
    await tool.locator('#etag-exists').check();
    for (const [server, request, code] of [
      ['bad', '"v1"', 'current'], ['"v1"', '"v1",', 'header'],
      ['"v1"', 'x'.repeat(8193), 'limit'], ['"v1"', Array(101).fill('""').join(','), 'count'],
    ]) {
      await current.fill(server); await header.fill(request); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]);
      await expect(code === 'current' ? current : header).toBeFocused();
      await expect(code === 'current' ? current : header).toHaveAttribute('aria-invalid', 'true');
      await expect(tool.getByTestId('etag-outcome')).toHaveCount(0);
      await header.fill('"fixed"'); await expect(tool.getByRole('alert')).toHaveCount(0);
    }
    await header.fill('"bad",'); await run.click();
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
    expect(await tool.innerText()).not.toMatch(/etag\.|tools\.etag-checker\.|workbench\./);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('desktop/mobile, light/dark, RTL, maximum tags and keyboard report access', async ({ page }, info) => {
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).etag;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        await tool.locator('#etag-current').fill('"' + 'a'.repeat(510) + '"');
        await tool.locator('#etag-header').fill([...Array(99).fill('"miss"'), '"' + 'a'.repeat(510) + '"'].join(', '));
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('etag-outcome')).toHaveText(t.notModified);
        const summary = tool.locator('summary'); await summary.focus();
        if (await tool.locator('details').getAttribute('open') === null) await page.keyboard.press('Enter');
        const output = tool.getByTestId('tool-output'); await expect(output).toBeVisible();
        expect(JSON.parse(await output.inputValue()).candidates).toHaveLength(100);
        expect(await output.evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(320);
        expect(await tool.locator('#etag-header').evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(256);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}-large.png`), fullPage: true });
      }
    }
  }
});
