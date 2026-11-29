import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { locales } from '../src/i18n/config';

const id = 'sri-generator', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/sri-generator-additions/${locale}.json`, 'utf8'));
const token = (algorithm: string, value: string | Buffer) => `${algorithm}-${createHash(algorithm).update(value).digest('base64')}`;
const output = (value: string | Buffer) => ['sha256','sha384','sha512'].map(a => token(a, value)).join('\n');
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

test('discovery, keyboard, example, copy/download, file bytes, favorites and history', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('SRI integrity');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#sri-text'), metadata = tool.locator('#sri-metadata');
  const run = tool.getByRole('button', { name: 'Generate / verify', exact: true });
  await tool.getByRole('button', { name: 'Load example', exact: true }).click();
  const example = 'console.log("Hello, SRI!");\n';
  await expect(input).toHaveValue(example); await expect(input).toBeFocused();
  await page.keyboard.press('Tab'); await expect(metadata).toBeFocused();
  await page.keyboard.press('Tab'); await expect(run).toBeFocused(); await page.keyboard.press('Enter');
  await expect(tool.getByTestId('tool-output')).toHaveValue(output(example));
  await expect(tool.getByTestId('sri-bytes')).toHaveText(String(Buffer.byteLength(example)));
  await tool.getByRole('button', { name: 'Copy', exact: true }).click(); await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(output(example));
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('integrity.txt');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(output(example));
  await metadata.fill(token('sha384', example)); await run.click();
  await expect(tool.getByTestId('sri-verdict')).toHaveText('Integrity matches');
  await page.screenshot({ path: info.outputPath('en-desktop-valid.png'), fullPage: true });
  await metadata.fill(`${token('sha512', 'wrong')} ${token('sha256', example)}`); await run.click();
  await expect(tool.getByTestId('sri-verdict')).toHaveText('Integrity does not match');
  await expect(tool.getByTestId('sri-strongest')).toHaveText('sha512');
  await metadata.fill('sha256-not-a-digest'); await expect(tool.getByTestId('sri-result')).toHaveCount(0); await run.click();
  await expect(tool.getByRole('alert')).toHaveText(messages('en').sriGenerator.errors.metadataFormat);
  await expect(metadata).toBeFocused();
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(metadata).toHaveValue(''); await expect(input).toBeFocused();
  await expect(tool.getByRole('alert')).toHaveCount(0); await run.click();
  await expect(tool.getByTestId('tool-output')).toHaveValue(output('')); await expect(tool.getByTestId('sri-bytes')).toHaveText('0');
  await tool.locator('#sri-mode').selectOption('file'); await run.click();
  await expect(tool.getByRole('alert')).toHaveText(messages('en').sriGenerator.errors.fileRequired);
  const bytes = Buffer.from([0,255,128,239,187,191,13,10,0]);
  await tool.locator('#sri-file').setInputFiles({ name: 'binary-resource.bin', mimeType: 'application/octet-stream', buffer: bytes });
  await run.click(); await expect(tool.getByTestId('tool-output')).toHaveValue(output(bytes));
  await expect(tool.getByTestId('sri-bytes')).toHaveText('9');
  await tool.locator('#sri-mode').selectOption('text'); await tool.locator('#sri-mode').selectOption('file');
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(messages('en').sriGenerator.errors.fileRequired);
  await tool.locator('#sri-file').setInputFiles({ name: 'large.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(messages('en').sriGenerator.errors.size);
  await expect(tool.locator('#sri-file')).toBeFocused();
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(tool.locator('#sri-file')).toHaveValue('');
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('subresource integrity');
  await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 languages: mobile search, complete metadata, strongest rules and localized errors', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.sriGenerator, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#sri-text'), metadata = tool.locator('#sri-metadata');
    const run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.text); await expect(metadata).toHaveAccessibleName(t.metadata);
    for (const key of ['inputHelp','metadataHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible();
    await tool.locator('summary').focus(); await page.keyboard.press('Enter');
    for (const key of ['help','strongestHelp']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible();
    await page.keyboard.press('Enter');
    const source = '你好 🌍\n'; await input.fill(source);
    await metadata.fill(`${token('sha384', 'wrong')} ${token('sha384', source)} ${token('sha256', 'wrong')}`); await run.click();
    await expect(tool.getByTestId('sri-verdict')).toHaveText(t.match);
    await expect(tool.getByTestId('sri-strongest')).toHaveText('sha384');
    await expect(tool.getByTestId('tool-output')).toHaveValue(output(source));
    await expect(tool.getByTestId('sri-bytes')).toHaveText(String(Buffer.byteLength(source)));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    await metadata.fill(`${token('sha512', 'wrong')} ${token('sha256', source)}`); await run.click();
    await expect(tool.getByTestId('sri-verdict')).toHaveText(t.mismatch);
    for (const [value, code] of [['sha1-AAAA','metadataFormat'],[' '.repeat(8193),'metadataLimit']]) {
      await metadata.fill(value); await run.click();
      await expect(tool.getByRole('alert')).toHaveText(t.errors[code]); await expect(metadata).toBeFocused();
      await expect(metadata).toHaveAttribute('aria-invalid','true'); await expect(tool.getByTestId('sri-result')).toHaveCount(0);
      if (code === 'metadataFormat') await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
    }
    await metadata.fill(''); await expect(metadata).toHaveAttribute('aria-invalid','false');
    await tool.locator('#sri-mode').selectOption('file'); await run.click();
    await expect(tool.getByRole('alert')).toHaveText(t.errors.fileRequired);
    expect(await tool.innerText()).not.toMatch(/sriGenerator\.|tools\.sri-generator\.|workbench\./);
    await tool.locator('#sri-file').setInputFiles({ name: '资源.js', mimeType: 'text/javascript', buffer: Buffer.from(source) });
    await run.click(); await expect(tool.getByTestId('tool-output')).toHaveValue(output(source));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('mobile/desktop themes and RTL, unavailable crypto, and clearing in-flight results', async ({ page }, info) => {
  for (const locale of ['en','ar']) {
    const t = messages(locale).sriGenerator;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390,1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light','dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        await tool.locator('#sri-text').fill('abc'); await tool.locator('#sri-metadata').fill(token('sha512','abc'));
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('sri-verdict')).toHaveText(t.match);
        await expect(tool.getByTestId('tool-output')).toHaveAttribute('dir','ltr');
        if (locale === 'ar' && width === 1440) {
          if (await tool.locator('details').getAttribute('open') === null) await tool.locator('summary').click();
          await expect(tool.locator('bdi')).toHaveAttribute('dir','ltr');
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}.png`), fullPage: true });
      }
    }
  }
  await page.goto(path);
  const tool = page.locator(`[data-tool="${id}"]`), run = tool.getByRole('button', { name: 'Generate / verify', exact: true });
  await page.evaluate(() => { crypto.subtle.digest = () => Promise.reject(new Error('test failure')); });
  await run.click(); await expect(tool.getByRole('alert')).toHaveText(messages('en').sriGenerator.errors.unavailable);
  await page.reload();
  await page.evaluate(() => {
    const original = crypto.subtle.digest.bind(crypto.subtle);
    const state = window as unknown as { releaseSri: () => void; sriPending: number };
    state.sriPending = 0;
    const gate = new Promise<void>(resolve => { state.releaseSri = resolve; });
    crypto.subtle.digest = async (...args) => { state.sriPending++; await gate; const result = await original(...args); state.sriPending--; return result; };
  });
  await tool.locator('#sri-text').fill('abc'); await run.click();
  await expect(tool.getByRole('button', { name: 'Calculating…', exact: true })).toBeDisabled();
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.evaluate(() => (window as unknown as { releaseSri: () => void }).releaseSri());
  await page.waitForFunction(() => (window as unknown as { sriPending: number }).sriPending === 0);
  await expect(tool.getByTestId('sri-result')).toHaveCount(0); await expect(tool.locator('#sri-text')).toHaveValue('');
});
