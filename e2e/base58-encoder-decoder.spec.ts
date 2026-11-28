import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";
const id = "base58-encoder-decoder";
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

test("search, alphabets, binary zeros, clipboard/download, errors and clear", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("tool-search").fill("Base58");
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  const tool = page.locator(`[data-tool="${id}"]`);
  const input = tool.getByLabel("Input data", { exact: true });
  const output = tool.getByLabel("Conversion result", { exact: true });
  const convert = tool.getByRole("button", { name: "Convert", exact: true });
  await tool.getByRole("button", { name: "Load example" }).click();
  await convert.click();
  await expect(output).toHaveValue("2NEpo7TZRRrLZSi2U");
  await expect(tool.getByTestId("b58-bytes")).toHaveText("Byte count: 12");
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "2NEpo7TZRRrLZSi2U",
  );
  const downloading = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("encoded.base58.txt");
  expect(readFileSync((await download.path())!, "utf8")).toBe(
    "2NEpo7TZRRrLZSi2U",
  );
  await tool.getByLabel("Byte representation").selectOption("hex");
  await expect(output).toHaveCount(0);
  await input.fill("00 00 61");
  await convert.click();
  await expect(output).toHaveValue("112g");
  await expect(tool.getByRole("status")).toBeEmpty();
  await tool.getByLabel("Alphabet").selectOption("flickr");
  await expect(output).toHaveCount(0);
  await convert.click();
  await expect(output).toHaveValue("112F");
  await tool.getByLabel("Operation").selectOption("decode");
  await input.fill("112F");
  await convert.click();
  await expect(output).toHaveValue("000061");
  const saving = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const hexFile = await saving;
  expect(hexFile.suggestedFilename()).toBe("decoded.hex.txt");
  expect(readFileSync((await hexFile.path())!, "utf8")).toBe("000061");
  await tool.getByLabel("Alphabet").selectOption("bitcoin");
  for (const invalid of [
    "",
    "11O",
    "0",
    " 2g",
    "2g\n",
    "1".repeat(2049),
    "1".repeat(10001),
  ]) {
    await input.fill(invalid);
    await convert.click();
    await expect(tool.getByRole("alert")).toContainText(
      !invalid
        ? "Enter data"
        : invalid.length > 10000
          ? "10000 UTF-16"
          : invalid.length > 2048
            ? "2048-byte"
            : "not in the selected Base58",
    );
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAttribute(
      "aria-describedby",
      "b58-hint b58-error",
    );
    await expect(input).toBeFocused();
    await expect(output).toHaveCount(0);
  }
  await tool.getByLabel("Byte representation").selectOption("text");
  await input.fill("5Q");
  await convert.click();
  await expect(tool.getByRole("alert")).toContainText("not valid UTF-8");
  await tool.getByLabel("Byte representation").selectOption("hex");
  await convert.click();
  await expect(output).toHaveValue("ff");
  await tool.getByLabel("Operation").selectOption("encode");
  await input.fill("0x61");
  await convert.click();
  await expect(tool.getByRole("alert")).toContainText("complete hexadecimal");
  await input.fill("00".repeat(2049));
  await convert.click();
  await expect(tool.getByRole("alert")).toContainText("2048-byte");
  await input.fill("00");
  await convert.click();
  await expect(output).toHaveValue("1");
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await tool.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(tool.getByLabel("Operation")).toHaveValue("encode");
  await expect(tool.getByLabel("Byte representation")).toHaveValue("text");
  await expect(tool.getByLabel("Alphabet")).toHaveValue("bitcoin");
  await expect(output).toHaveCount(0);
});

test("all 12 mobile locales, localized validation, RTL and prerendered SEO", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = JSON.parse(
      readFileSync(`src/i18n/messages/base58-additions/${locale}.json`, "utf8"),
    );
    const labels = messages.base58,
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
    await input.fill("Hello World!");
    await convert.click();
    await expect(output).toHaveValue("2NEpo7TZRRrLZSi2U");
    await tool.getByLabel(labels.operation).selectOption("decode");
    await input.fill("11O");
    await convert.click();
    await expect(tool.getByRole("alert")).toHaveText(
      labels.invalidCharacter.replace("{position}", "3"),
    );
    await expect(output).toHaveCount(0);
    await input.fill("2NEpo7TZRRrLZSi2U");
    await convert.click();
    await expect(output).toHaveValue("Hello World!");
    await expect(tool.getByRole("alert")).toHaveCount(0);
    expect(await tool.innerText()).not.toMatch(
      /base58\.|tools\.base58-encoder-decoder\./,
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
