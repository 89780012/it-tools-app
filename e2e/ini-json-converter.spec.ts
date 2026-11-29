import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";
const id = "ini-json-converter";
const path = `/tools/${id}`;
let errors: string[];
let toolRequests: string[];
test.beforeEach(async ({ page, baseURL }) => {
  errors = [];
  toolRequests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin === new URL(baseURL!).origin &&
      !url.pathname.startsWith("/api/")
    )
      return route.continue();
    if (
      ![
        "https://analytics.ahrefs.com/analytics.js",
        "https://www.googletagmanager.com/gtag/js?id=G-8Q613219YV",
      ].includes(url.href)
    )
      toolRequests.push(url.href);
    return route.abort();
  });
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(toolRequests).toEqual([]);
});

test("search, conversion, exact clipboard/download, validation and clear", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("tool-search").fill("INI");
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  const tool = page.locator(`[data-tool="${id}"]`);
  const input = tool.getByLabel("Configuration input", { exact: true });
  const output = tool.getByLabel("Conversion result", { exact: true });
  const run = tool.getByRole("button", { name: "Convert", exact: true });
  await tool.getByRole("button", { name: "Load example" }).click();
  await run.click();
  const json = await output.inputValue();
  expect(JSON.parse(json)).toEqual({
    name: "Demo",
    enabled: "true",
    server: {
      host: "localhost",
      port: "8080",
      path: "C:\\apps\\demo",
      message: "Hello 世界 🌍",
    },
  });
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json);
  const savingJson = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const jsonFile = await savingJson;
  expect(jsonFile.suggestedFilename()).toBe("config.json");
  expect(readFileSync((await jsonFile.path())!, "utf8")).toBe(json);
  await tool.getByLabel("Conversion direction").selectOption("toIni");
  await expect(output).toHaveCount(0);
  await input.fill(json);
  await run.click();
  const ini = await output.inputValue();
  expect(ini).toContain('path="C:\\\\apps\\\\demo"');
  expect(ini).toContain('port="8080"');
  await expect(tool.getByRole("status")).toBeEmpty();
  const savingIni = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const iniFile = await savingIni;
  expect(iniFile.suggestedFilename()).toBe("config.ini");
  expect(readFileSync((await iniFile.path())!, "utf8")).toBe(ini);
  for (const [value, message] of [
    ['{"a":1}', "Use a JSON object"],
    ['{"a":"1","a":"1"}', "Duplicate key"],
    ['{"a":}', "Enter valid JSON"],
    ['{"a=b":"x"}', "Names must be"],
  ]) {
    await input.fill(value);
    await run.click();
    await expect(tool.getByRole("alert")).toContainText(message);
    await expect(output).toHaveCount(0);
  }
  await tool.getByLabel("Conversion direction").selectOption("toJson");
  for (const [value, message] of [
    ["", "Enter a configuration"],
    ["a=1\na=2", "Line 2: Duplicate key"],
    ["[s]\n[s]", "Line 2: Duplicate key"],
    ['a="x" # note', "Line 1: Expected key=value"],
    ["invalid", "Line 1: Expected key=value"],
    ["x".repeat(100001), "100,000 UTF-16"],
  ]) {
    await input.fill(value);
    await run.click();
    await expect(tool.getByRole("alert")).toContainText(message);
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAttribute(
      "aria-describedby",
      "ini-hint ini-error",
    );
    await expect(input).toBeFocused();
    await expect(output).toHaveCount(0);
  }
  await input.fill(ini);
  await run.click();
  expect(JSON.parse(await output.inputValue())).toEqual(JSON.parse(json));
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await tool.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(tool.getByLabel("Conversion direction")).toHaveValue("toJson");
  await expect(output).toHaveCount(0);
});

test("all 12 mobile locales, localized validation, RTL and prerendered SEO", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = JSON.parse(
      readFileSync(`src/i18n/messages/ini-additions/${locale}.json`, "utf8"),
    );
    const labels = messages.ini,
      info = messages.tools[id];
    const route = `${locale === "en" ? "" : `/${locale}`}${path}`;
    const canonical = `https://www.toolkitpub.com${route}`;
    expect((await page.goto(route))?.ok()).toBe(true);
    await expect(page).toHaveTitle(`${info.meta.title} - IT Tools Collection`);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveAttribute(
      "dir",
      locale === "ar" ? "rtl" : "ltr",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      canonical,
    );
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      info.meta.description,
    );
    const prerender = await page.evaluate(
      (html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        return {
          title: doc.title,
          heading: doc.querySelector("[data-tool] h1")?.textContent,
          description: doc
            .querySelector('meta[name="description"]')
            ?.getAttribute("content"),
          canonical: doc
            .querySelector('link[rel="canonical"]')
            ?.getAttribute("href"),
          alternates: doc.querySelectorAll('link[rel="alternate"]').length,
        };
      },
      readFileSync(`dist${route}/index.html`, "utf8"),
    );
    expect(prerender).toEqual({
      title: `${info.meta.title} - IT Tools Collection`,
      heading: info.name,
      description: info.meta.description,
      canonical,
      alternates: 12,
    });
    expect(readFileSync(`dist/sitemap-${locale}.xml`, "utf8")).toContain(
      `<loc>${canonical}</loc>`,
    );
    const tool = page.locator(`[data-tool="${id}"]`);
    const input = tool.getByLabel(labels.data, { exact: true });
    const output = tool.getByLabel(labels.output, { exact: true });
    const convert = tool.getByRole("button", {
      name: labels.convert,
      exact: true,
    });
    await input.fill("name=Demo");
    await convert.click();
    await expect(output).toHaveValue('{\n  "name": "Demo"\n}');
    await tool.getByLabel(labels.operation).selectOption("toIni");
    await input.fill('{"name":"Demo","name":"Demo"}');
    await convert.click();
    await expect(tool.getByRole("alert")).toHaveText(labels.duplicate);
    await expect(output).toHaveCount(0);
    await input.fill('{"name":"Demo"}');
    await convert.click();
    await expect(output).toHaveValue('name="Demo"\n');
    await expect(tool.getByRole("alert")).toHaveCount(0);
    expect(await tool.innerText()).not.toMatch(
      /ini\.|tools\.ini-json-converter\./,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    if (locale === "zh" || locale === "ar")
      await page.screenshot({
        path: testInfo.outputPath(`${locale}-mobile.png`),
        fullPage: true,
      });
  }
});

test("desktop and mobile, light and dark themes", async ({
  page,
}, testInfo) => {
  await page.goto(path);
  const tool = page.locator(`[data-tool="${id}"]`);
  await tool.getByRole("button", { name: "Load example" }).click();
  await tool.getByRole("button", { name: "Convert", exact: true }).click();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light", "Dark"]) {
      await page.getByRole("button", { name: "Toggle theme" }).click();
      await page.getByRole("menuitem", { name: theme, exact: true }).click();
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${theme.toLowerCase()}\\b`),
      );
      await expect(page.getByRole("menu")).toBeHidden();
      await expect(tool.getByLabel("Conversion result")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`${theme.toLowerCase()}-${width}.png`),
        fullPage: true,
      });
    }
  }
});
