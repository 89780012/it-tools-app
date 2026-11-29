import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';

const id = 'dependency-sorter', path = `/tools/${id}`;
const messages = (locale: string) => JSON.parse(readFileSync(`src/i18n/messages/dependency-additions/${locale}.json`, 'utf8'));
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

test('discovery, keyboard execution, cycle, export, favorites and recent tools', async ({ page }, info) => {
  await page.goto('/'); await page.getByTestId('tool-search').fill('topological sort');
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href', path);
  const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#dependency-input');
  await tool.getByRole('button', { name: 'Load example', exact: true }).click(); await expect(input).toBeFocused();
  await page.keyboard.press('Tab'); await expect(tool.getByRole('button', { name: 'Sort dependencies', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tool.getByTestId('dependency-order').locator('li')).toHaveText(['install', 'compile', 'bundle', 'test', 'deploy']);
  await expect(tool.getByTestId('dependency-layers').locator('li')).toHaveCount(4);
  await tool.locator('summary').focus(); await page.keyboard.press('Enter');
  const report = await tool.getByTestId('tool-output').inputValue();
  expect(JSON.parse(report)).toMatchObject({ nodes: 5, edges: 5, order: ['install', 'compile', 'bundle', 'test', 'deploy'], cycle: null });
  await tool.getByRole('button', { name: 'Copy', exact: true }).click(); await expect(tool.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  const pending = page.waitForEvent('download'); await tool.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await pending; expect(download.suggestedFilename()).toBe('dependency-order.json');
  expect(readFileSync((await download.path())!, 'utf8')).toBe(report);
  await page.screenshot({ path: info.outputPath('en-desktop-report.png'), fullPage: true });
  await input.fill('{"a":["b"],"b":["a"],"independent":[]}');
  await expect(tool.getByTestId('dependency-order')).toHaveCount(0);
  await tool.getByRole('button', { name: 'Sort dependencies', exact: true }).click();
  await expect(tool.getByTestId('dependency-cycle')).toHaveText('"a" → "b" → "a"');
  expect(JSON.parse(await tool.getByTestId('tool-output').inputValue())).toMatchObject({ order: null, layers: null, cycle: ['a', 'b', 'a'] });
  await tool.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(input).toHaveValue(''); await expect(input).toBeFocused();
  await expect(tool.getByTestId('dependency-status')).toHaveCount(0);
  await page.goto('/'); await page.getByTestId('view-favorites').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId('view-recent').click(); await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press('Control+k'); const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('dependency graph'); await dialog.locator(`a[href="${path}"]`).focus(); await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden(); await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 languages: mobile search, SEO, valid graph, cycles and every error', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale), t = m.dependency, meta = m.tools[id], prefix = locale === 'en' ? '' : `/${locale}`;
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
    const tool = page.locator(`[data-tool="${id}"]`), input = tool.locator('#dependency-input'), run = tool.getByRole('button', { name: t.run, exact: true });
    await expect(tool.getByRole('heading', { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.input); await expect(input).toHaveAttribute('dir', 'ltr');
    for (const key of ['hint', 'help', 'limits']) await expect(tool.getByText(t[key], { exact: true })).toBeVisible();
    await input.fill('{"app":["test","bundle","test"],"test":["compile"],"bundle":["compile"],"compile":[]}'); await run.click();
    await expect(tool.getByTestId('dependency-status')).toHaveText(t.success);
    await expect(tool.getByText(t.counts.replace('{nodes}', '4').replace('{edges}', '4'), { exact: true })).toBeVisible();
    await expect(tool.getByTestId('dependency-order').locator('li')).toHaveText(['compile', 'bundle', 'test', 'app']);
    await expect(tool.getByTestId('dependency-layers').locator('li')).toHaveCount(3);
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-valid.png`), fullPage: true });
    await input.fill('{"a":["b"],"b":["a"]}'); await run.click();
    await expect(tool.getByTestId('dependency-status')).toHaveText(t.cyclic);
    await expect(tool.getByTestId('dependency-cycle')).toHaveText('"a" → "b" → "a"');
    await expect(tool.getByText(t.cycleHelp, { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-cycle.png`), fullPage: true });
    for (const [source, code] of [
      ['x'.repeat(50001), 'inputLimit'], ['{bad}', 'json'], ['{"x":[1]}', 'shape'], ['{"x":[],"x":[]}', 'duplicate'],
      ['{" ":[]}', 'name'], ['{}', 'nodes'], [JSON.stringify({ a: [], b: Array(2001).fill('a') }), 'edges'], ['{"app":["missing"]}', 'missing'],
    ]) {
      await input.fill(source); await run.click();
      await expect(tool.getByRole('alert')).toContainText(t.errors[code]);
      await expect(input).toBeFocused(); await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(tool.getByTestId('dependency-status')).toHaveCount(0);
      await input.fill('{"fixed":[]}'); await expect(tool.getByRole('alert')).toHaveCount(0);
    }
    await input.fill('{"app":["missing"]}'); await run.click();
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-error.png`), fullPage: true });
    if (locale === 'ar') {
      await input.fill(JSON.stringify({ 'ألف': ['باء'], 'باء': ['جيم'], 'جيم': ['ألف'] })); await run.click();
      const cycleNames = tool.getByTestId('dependency-cycle').locator('bdi');
      await expect(cycleNames).toHaveText(['"ألف"', '"باء"', '"جيم"', '"ألف"']);
      const positions = await cycleNames.evaluateAll(elements => elements.map(el => el.getBoundingClientRect().left));
      expect(positions.every((position, index) => !index || position > positions[index - 1])).toBe(true);
      await page.screenshot({ path: info.outputPath('ar-mobile-arabic-cycle.png'), fullPage: true });
      await input.fill(JSON.stringify({ 'باء': [], 'ألف': [], 'جيم': ['ألف', 'باء'] })); await run.click();
      await expect(tool.getByTestId('dependency-order').locator('li')).toHaveText(['ألف', 'باء', 'جيم']);
      const layerNames = tool.getByTestId('dependency-layers').locator('li').first().locator('bdi');
      await expect(layerNames).toHaveText(['"ألف"', '"باء"']);
      const layerPositions = await layerNames.evaluateAll(elements => elements.map(el => el.getBoundingClientRect().left));
      expect(layerPositions[0]).toBeLessThan(layerPositions[1]);
      await page.screenshot({ path: info.outputPath('ar-mobile-arabic-order.png'), fullPage: true });
    }
    expect(await tool.innerText()).not.toMatch(/dependency\.|tools\.dependency-sorter\.|workbench\.|\{(?:nodes|edges|number)\}/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('desktop/mobile light/dark RTL, long names and 200 task keyboard scrolling', async ({ page }, info) => {
  const names = Array.from({ length: 200 }, (_, i) => `${i}`.padStart(3, '0') + '-'.repeat(97));
  const graph = Object.fromEntries(names.map((name, i) => [name, i ? [names[i - 1]] : []]));
  for (const locale of ['en', 'ar']) {
    const t = messages(locale).dependency;
    const theme = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8')).theme;
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}${path}`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await page.getByRole('button', { name: 'Toggle theme' }).click();
        await page.getByRole('menuitem', { name: theme[mode], exact: true }).click();
        await expect(page.locator('html')).toHaveClass(new RegExp(mode));
        const tool = page.locator(`[data-tool="${id}"]`);
        await tool.locator('#dependency-input').fill(JSON.stringify(graph));
        await tool.getByRole('button', { name: t.run, exact: true }).click();
        await expect(tool.getByTestId('dependency-order').locator('li')).toHaveCount(200);
        await expect(tool.getByTestId('dependency-layers').locator('li')).toHaveCount(200);
        for (const name of ['dependency-order', 'dependency-layers']) {
          const region = tool.getByTestId(name);
          await region.focus(); await expect(region).toBeFocused(); await page.keyboard.press('End');
          await expect.poll(() => region.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
          expect(await region.evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(256);
        }
        if (await tool.locator('details').getAttribute('open') === null) await tool.locator('summary').click();
        expect(JSON.parse(await tool.getByTestId('tool-output').inputValue()).order).toEqual(names);
        expect(await tool.locator('#dependency-input').evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(384);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath(`${locale}-${width}-${mode}-large.png`), fullPage: true });
      }
    }
  }
});
