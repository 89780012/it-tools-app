import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";

const id = "content-disposition-parser";
const path = `/tools/${id}`;
const example = `Content-Disposition: attachment; filename="report-2026.pdf"; filename*=UTF-8'zh'%E6%8A%A5%E5%91%8A-2026.pdf`;
const expected = {
  disposition: "attachment",
  filename: "报告-2026.pdf",
  filenameSource: "filename*",
  charset: "utf-8",
  language: "zh",
  parameters: [
    { name: "filename", value: "report-2026.pdf" },
    { name: "filename*", value: "UTF-8'zh'%E6%8A%A5%E5%91%8A-2026.pdf" },
  ],
};
const messagesFor = (locale: string) =>
  JSON.parse(
    readFileSync(
      `src/i18n/messages/content-disposition-additions/${locale}.json`,
      "utf8",
    ),
  );
const invalid: [string, string][] = [
  ["", "empty"],
  ['inline; filename="open', "syntax"],
  ["inline; filename=a; FILENAME=b", "duplicate"],
  ["attachment; filename*=UTF-8''%GG", "extended"],
  ["attachment; filename*=UTF-16''abc", "charset"],
  ["attachment; filename*=UTF-8''%FF", "encoding"],
  ["inline\nX-Test: bad", "control"],
  [
    "inline" + Array.from({ length: 65 }, (_, i) => `; a${i}=v`).join(""),
    "parameterLimit",
  ],
  ["x".repeat(16385), "inputLimit"],
];
let errors: string[], requests: string[];
test.beforeEach(async ({ page, baseURL }) => {
  errors = [];
  requests = [];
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
      requests.push(url.href);
    return route.abort();
  });
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(requests).toEqual([]);
});

test("search, keyboard, decoded filename, exports, limits, saved tools and recovery", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByTestId("tool-search").fill("international filename");
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(
    page.locator('[data-slot="sidebar-container"] a[aria-current="page"]'),
  ).toHaveAttribute("href", path);
  const tool = page.locator(`[data-tool="${id}"]`);
  const input = tool.getByLabel("Content-Disposition header or value");
  const run = tool.getByRole("button", { name: "Parse header", exact: true });
  const output = tool.getByLabel("Parsed header (JSON)");
  await tool.getByRole("button", { name: "Load example", exact: true }).click();
  await expect(input).toHaveValue(example);
  await expect(input).toBeFocused();
  await page.keyboard.press("Control+Enter");
  await expect(tool.getByTestId("disposition-filename")).toHaveText(
    "报告-2026.pdf",
  );
  const json = JSON.stringify(expected, null, 2);
  await expect(output).toHaveValue(json);
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(json);
  const downloading = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("content-disposition.json");
  expect(readFileSync((await download.path())!, "utf8")).toBe(json);
  for (const [value, filename] of [
    [
      "attachment; filename*=ISO-8859-1'fr'caf%E9.txt; filename=backup",
      "café.txt",
    ],
    ["attachment; filename*=UTF-8''a+b%2B.txt", "a+b+.txt"],
    ['inline; filename=""', ""],
    ["inline", null],
    ['attachment; filename="../<script>.txt"', "../<script>.txt"],
  ]) {
    await input.fill(value!);
    await expect(output).toHaveCount(0);
    await run.click();
    expect(JSON.parse(await output.inputValue()).filename).toBe(filename);
    await expect(tool.getByRole("status")).toBeEmpty();
    await expect(tool.locator("script")).toHaveCount(0);
  }
  const boundary = "a".repeat(16384 - 'attachment; filename=""'.length);
  const started = Date.now();
  await input.fill(`attachment; filename="${boundary}"`);
  await run.click();
  expect(JSON.parse(await output.inputValue()).filename).toBe(boundary);
  await info.attach("boundary-metrics.json", {
    body: JSON.stringify({
      interactionMilliseconds: Date.now() - started,
      outputUnits: (await output.inputValue()).length,
    }),
    contentType: "application/json",
  });
  await input.fill("inline".padEnd(16384, " "));
  await run.click();
  expect(JSON.parse(await output.inputValue()).filename).toBeNull();
  const labels = messagesFor("en").contentDisposition;
  for (const [value, code] of invalid) {
    await input.fill(value);
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(labels.errors[code]);
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAttribute(
      "aria-describedby",
      "disposition-hint disposition-error",
    );
    await expect(output).toHaveCount(0);
  }
  await tool.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await page.goto("/");
  await page.getByTestId("view-favorites").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId("view-recent").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("filename*");
  await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test("12 mobile languages: discovery, localized errors, recovery, SEO and RTL", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = messagesFor(locale),
      labels = messages.contentDisposition,
      meta = messages.tools[id];
    const prefix = locale === "en" ? "" : `/${locale}`;
    await page.goto(prefix || "/");
    await page.getByTestId("tool-search").fill(meta.name);
    await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`));
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveAttribute(
      "dir",
      locale === "ar" ? "rtl" : "ltr",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://www.toolkitpub.com${prefix}${path}`,
    );
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12);
    for (const [selector, content] of [
      ['meta[name="description"]', meta.meta.description],
      ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title],
      ['meta[property="og:description"]', meta.meta.description],
      ['meta[name="twitter:title"]', meta.meta.title],
      ['meta[name="twitter:description"]', meta.meta.description],
    ])
      await expect(page.locator(selector)).toHaveAttribute("content", content);
    const tool = page.locator(`[data-tool="${id}"]`);
    await expect(tool.getByRole("heading", { level: 1 })).toHaveText(meta.name);
    const input = tool.getByLabel(labels.input, { exact: true });
    const run = tool.getByRole("button", { name: labels.run, exact: true });
    const output = tool.getByLabel(labels.output, { exact: true });
    await input.fill(example);
    await run.click();
    expect(JSON.parse(await output.inputValue())).toEqual(expected);
    for (const [value, code] of invalid) {
      await input.fill(value);
      await run.click();
      await expect(tool.getByRole("alert")).toHaveText(labels.errors[code]);
      await expect(input).toBeFocused();
      await expect(output).toHaveCount(0);
    }
    await input.fill(example);
    await run.click();
    await expect(tool.getByRole("alert")).toHaveCount(0);
    expect(JSON.parse(await output.inputValue())).toEqual(expected);
    await expect(input).toHaveAttribute("dir", "ltr");
    expect(await tool.innerText()).not.toMatch(
      /contentDisposition\.|tools\.content-disposition-parser\.|workbench\./,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath(`${locale}-mobile.png`),
      fullPage: true,
    });
  }
});

test("desktop and mobile, light and dark themes, Arabic RTL", async ({
  page,
}, info) => {
  for (const locale of ["en", "ar"]) {
    const labels = messagesFor(locale).contentDisposition;
    const themeLabels = JSON.parse(
      readFileSync(`src/i18n/messages/${locale}.json`, "utf8"),
    ).theme;
    await page.goto(`${locale === "en" ? "" : `/${locale}`}${path}`);
    const tool = page.locator(`[data-tool="${id}"]`);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ["light", "dark"]) {
        await page.getByRole("button", { name: "Toggle theme" }).click();
        await page
          .getByRole("menuitem", { name: themeLabels[theme], exact: true })
          .click();
        await expect(page.getByRole("menu")).toBeHidden();
        await expect(page.locator("html")).toHaveClass(
          new RegExp(`\\b${theme}\\b`),
        );
        await tool.getByLabel(labels.input).fill(example);
        await tool
          .getByRole("button", { name: labels.run, exact: true })
          .click();
        await expect(tool.getByLabel(labels.output)).toBeVisible();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath(`${locale}-${theme}-${width}.png`),
          fullPage: true,
        });
      }
    }
  }
});
