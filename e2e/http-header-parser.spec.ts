import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";
const id = "http-header-parser";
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

test("search, ordered/grouped JSON, exact clipboard/download, validation and clear", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("tool-search").fill("HTTP headers");
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  const tool = page.locator(`[data-tool="${id}"]`);
  const input = tool.getByLabel("Raw HTTP headers", { exact: true });
  const output = tool.getByLabel("Headers JSON", { exact: true });
  const run = tool.getByRole("button", { name: "Parse headers", exact: true });
  const format = tool.getByLabel("JSON structure");
  await tool.getByRole("button", { name: "Load example" }).click();
  await run.click();
  const json = await output.inputValue();
  expect(JSON.parse(json)).toEqual({
    startLine: "HTTP/1.1 200 OK",
    headers: [
      { name: "Content-Type", value: "application/json; charset=utf-8" },
      { name: "Cache-Control", value: "private, max-age=0" },
      { name: "Set-Cookie", value: "session=demo; Path=/; HttpOnly" },
      { name: "Set-Cookie", value: "theme=dark; Path=/" },
      { name: "X-Request-ID", value: "example:123" },
      { name: "X-Empty", value: "" },
    ],
  });
  await expect(
    tool.getByText("Header fields: 6; distinct names: 5", { exact: true }),
  ).toBeVisible();
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json);
  const saving = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe("headers.json");
  expect(readFileSync((await file.path())!, "utf8")).toBe(json);
  await format.selectOption("grouped");
  expect(JSON.parse(await output.inputValue()).headers["set-cookie"]).toEqual([
    "session=demo; Path=/; HttpOnly",
    "theme=dark; Path=/",
  ]);
  await expect(tool.getByRole("status")).toBeEmpty();
  await input.fill(
    'GET /api?q=1 HTTP/1.1\r\nHost: example.com\r\nX-HTML: <img src="https://example.com/pixel">\r\nx-html: text:with,commas\r\n__proto__: safe\r\n\r\n',
  );
  await expect(output).toHaveCount(0);
  await run.click();
  const grouped = await output.inputValue();
  expect(JSON.parse(grouped)).toEqual({
    startLine: "GET /api?q=1 HTTP/1.1",
    headers: {
      host: ["example.com"],
      "x-html": ['<img src="https://example.com/pixel">', "text:with,commas"],
      ["__proto__"]: ["safe"],
    },
  });
  const savingGrouped = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const groupedFile = await savingGrouped;
  expect(readFileSync((await groupedFile.path())!, "utf8")).toBe(grouped);
  for (const [value, message] of [
    ["", "Enter an HTTP header block"],
    ["X: y\n folded", "Line 2: Lines beginning"],
    ["Bad Name: value", "Line 1: Expected Name: value"],
    [":status: 200", "Line 1: Expected Name: value"],
    ["X: y\n\nbody", "Line 3: Only one header block"],
    [
      "HTTP/1.1 100 Continue\n\nHTTP/1.1 200 OK",
      "Line 3: Only one header block",
    ],
    ["x".repeat(100001), "100,000 UTF-16"],
    [
      Array.from({ length: 2001 }, () => "X: y").join("\n"),
      "Line 2001: Header block exceeds",
    ],
  ]) {
    await input.fill(value);
    await run.click();
    await expect(tool.getByRole("alert")).toContainText(message);
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAttribute(
      "aria-describedby",
      "headers-hint headers-error",
    );
    await expect(input).toBeFocused();
    await expect(output).toHaveCount(0);
  }
  await input.fill("HTTP/2 204");
  await run.click();
  expect(JSON.parse(await output.inputValue())).toEqual({
    startLine: "HTTP/2 204",
    headers: {},
  });
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await tool.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(format).toHaveValue("ordered");
  await expect(output).toHaveCount(0);
});

test("all 12 mobile locales, localized validation, RTL and prerendered SEO", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = JSON.parse(
      readFileSync(
        `src/i18n/messages/http-headers-additions/${locale}.json`,
        "utf8",
      ),
    );
    const labels = messages.httpHeaders,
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
    const run = tool.getByRole("button", { name: labels.parse, exact: true });
    await input.fill("X-Test: one\nx-test: two");
    await run.click();
    expect(JSON.parse(await output.inputValue()).headers).toEqual([
      { name: "X-Test", value: "one" },
      { name: "x-test", value: "two" },
    ]);
    await tool.getByLabel(labels.format).selectOption("grouped");
    expect(JSON.parse(await output.inputValue()).headers).toEqual({
      "x-test": ["one", "two"],
    });
    await input.fill("Invalid name: value");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(
      `${labels.line.replace("{line}", "1")} ${labels.syntax}`,
    );
    await expect(output).toHaveCount(0);
    await input.fill("X-Test: recovered");
    await run.click();
    expect(JSON.parse(await output.inputValue()).headers).toEqual({
      "x-test": ["recovered"],
    });
    await expect(tool.getByRole("alert")).toHaveCount(0);
    expect(await tool.innerText()).not.toMatch(
      /httpHeaders\.|tools\.http-header-parser\./,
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
  await tool
    .getByRole("button", { name: "Parse headers", exact: true })
    .click();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light", "Dark"]) {
      await page.getByRole("button", { name: "Toggle theme" }).click();
      await page.getByRole("menuitem", { name: theme, exact: true }).click();
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${theme.toLowerCase()}\\b`),
      );
      await expect(page.getByRole("menu")).toBeHidden();
      await expect(tool.getByLabel("Headers JSON")).toBeVisible();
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
