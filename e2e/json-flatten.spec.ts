import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";
const id = "json-flatten";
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

test("search, both operations, exact clipboard/download, errors and reset", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("tool-search").fill("JSON flatten");
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  const tool = page.locator(`[data-tool="${id}"]`);
  const input = tool.getByLabel("Input JSON", { exact: true });
  const output = tool.getByLabel("Result JSON", { exact: true });
  const convert = tool.getByRole("button", { name: "Convert", exact: true });
  await tool.getByRole("button", { name: "Load example" }).click();
  await tool.getByLabel("Output format").selectOption("compact");
  await convert.click();
  const flat =
    '{"/user/name":"Ada","/user/active":false,"/a~1b/~0key":9007199254740993,"/items":[{"id":1},2],"/empty":{}}';
  await expect(output).toHaveValue(flat);
  await expect(tool.getByText("Path entries: 5")).toBeVisible();
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(flat);
  const downloading = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("flattened.json");
  expect(readFileSync((await download.path())!, "utf8")).toBe(flat);
  await tool.getByLabel("Operation").selectOption("unflatten");
  await expect(output).toHaveCount(0);
  await input.fill(flat);
  await convert.click();
  const restored =
    '{"user":{"name":"Ada","active":false},"a/b":{"~key":9007199254740993},"items":[{"id":1},2],"empty":{}}';
  await expect(output).toHaveValue(restored);
  const saving = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const restoredFile = await saving;
  expect(restoredFile.suggestedFilename()).toBe("unflattened.json");
  expect(readFileSync((await restoredFile.path())!, "utf8")).toBe(restored);
  for (const [source, message] of [
    ["{", "Invalid JSON"],
    ['{"/a":1,"/a":1}', "Duplicate object keys"],
    ['{"/a":1,"/a/b":2}', 'Overlapping paths at "/a/b"'],
    ['{"/a~2":0}', "Invalid JSON Pointer"],
    ['{"/a":{"b":1}}', "non-empty object"],
    ["[]", "requires a JSON object"],
  ]) {
    await input.fill(source);
    await convert.click();
    await expect(tool.getByRole("alert")).toContainText(message);
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAttribute(
      "aria-describedby",
      "flatten-hint flatten-error",
    );
    await expect(input).toBeFocused();
    await expect(output).toHaveCount(0);
  }
  await input.fill('{"/0":false,"/x":null,"/empty":{},"/a~1b/~01":[]}');
  await convert.click();
  await expect(output).toHaveValue(
    '{"0":false,"x":null,"empty":{},"a/b":{"~1":[]}}',
  );
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await tool.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(tool.getByLabel("Operation")).toHaveValue("flatten");
  await expect(tool.getByLabel("Output format")).toHaveValue("2");
  await expect(output).toHaveCount(0);
  await convert.click();
  await expect(tool.getByRole("alert")).toHaveText("Enter JSON to convert.");
  await tool.getByRole("button", { name: "Load example" }).click();
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await convert.click();
  await expect(output).toBeVisible();
});

test("all 12 mobile locales, localized validation, RTL and prerendered SEO", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = JSON.parse(
      readFileSync(
        `src/i18n/messages/json-flatten-additions/${locale}.json`,
        "utf8",
      ),
    );
    const labels = messages.jsonFlatten,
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
    await input.fill('{"你好":{"a/b":9007199254740993},"x":[false,null]}');
    await convert.click();
    await expect(output).toHaveValue(
      '{\n  "/你好/a~1b": 9007199254740993,\n  "/x": [\n    false,\n    null\n  ]\n}',
    );
    await tool.getByLabel(labels.operation).selectOption("unflatten");
    await input.fill('{"/a":1,"/a/b":2}');
    await convert.click();
    await expect(tool.getByRole("alert")).toHaveText(
      labels.conflict.replace("{path}", '"/a/b"'),
    );
    await input.fill('{"/你好/😀":null}');
    await convert.click();
    await expect(output).toHaveValue('{\n  "你好": {\n    "😀": null\n  }\n}');
    await expect(tool.getByRole("alert")).toHaveCount(0);
    expect(await tool.innerText()).not.toMatch(
      /jsonFlatten\.|tools\.json-flatten\./,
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
      await expect(tool.getByLabel("Result JSON")).toBeVisible();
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
