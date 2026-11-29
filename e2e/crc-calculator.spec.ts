import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";

const id = "crc-calculator",
  path = `/tools/${id}`;
const messages = (locale: string) =>
  JSON.parse(
    readFileSync(`src/i18n/messages/crc-additions/${locale}.json`, "utf8"),
  );
let errors: string[], external: string[];
test.beforeEach(async ({ page, baseURL }) => {
  errors = [];
  external = [];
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
      external.push(url.href);
    return route.abort();
  });
});
test.afterEach(() => {
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test("discovery, keyboard, checksums, clipboard, downloads, binary files and errors", async ({
  page,
}, info) => {
  const t = messages("en").crc;
  await page.goto("/");
  await page.getByTestId("tool-search").fill("cyclic redundancy");
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(
    page.locator('[data-slot="sidebar-container"] a[aria-current="page"]'),
  ).toHaveAttribute("href", path);
  const tool = page.locator(`[data-tool="${id}"]`),
    input = tool.locator("#crc-input"),
    mode = tool.locator("#crc-mode");
  const run = tool.getByRole("button", { name: t.run, exact: true }),
    output = tool.getByTestId("tool-output");
  await run.click();
  await expect(tool.getByTestId("crc32-hex")).toHaveText("00000000");
  await expect(tool.getByTestId("crc-bytes")).toHaveText("0");
  await tool.getByRole("button", { name: "Load example", exact: true }).click();
  await expect(input).toBeFocused();
  await expect(output).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(run).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(tool.getByTestId("crc32-hex")).toHaveText("CBF43926");
  await expect(tool.getByTestId("crc32c-hex")).toHaveText("E3069283");
  await expect(tool.getByTestId("crc32-decimal")).toHaveText("3421780262");
  await expect(tool.getByTestId("crc32-littleEndian")).toHaveText(
    "26 39 F4 CB",
  );
  const report = await output.inputValue();
  expect(report).toContain(`${t.bytes}: 9`);
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    report,
  );
  const pending = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("crc-report.txt");
  expect(readFileSync((await download.path())!, "utf8")).toBe(report);
  for (const [format, checksum] of [
    ["crc32", "CBF43926"],
    ["crc32c", "E3069283"],
  ]) {
    await tool.locator("#crc-export").selectOption(format);
    await expect(output).toHaveValue(checksum);
    await tool.getByRole("button", { name: "Copy", exact: true }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      checksum,
    );
    const rawPending = page.waitForEvent("download");
    await tool.getByRole("button", { name: "Download", exact: true }).click();
    const raw = await rawPending;
    expect(raw.suggestedFilename()).toBe(`${format}.txt`);
    expect(readFileSync((await raw.path())!, "utf8")).toBe(checksum);
  }
  await page.screenshot({
    path: info.outputPath("en-desktop-checksums.png"),
    fullPage: true,
  });
  await input.fill("中😀");
  await run.click();
  await expect(tool.getByTestId("crc-bytes")).toHaveText("7");
  await input.fill("a".repeat(200001));
  await run.click();
  await expect(tool.getByRole("alert")).toHaveText(t.errors.textLimit);
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(output).toHaveCount(0);
  await mode.selectOption("hex");
  await input.fill("31 32 33 34 35 36 37 38 39");
  await run.click();
  await expect(tool.getByTestId("crc32c-hex")).toHaveText("E3069283");
  for (const text of ["0", "0x12", "AA:BB", "GG", "ab\u00A0cd"]) {
    await input.fill(text);
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(t.errors.hex);
    await expect(output).toHaveCount(0);
  }
  await input.fill(" ".repeat(600001));
  await run.click();
  await expect(tool.getByRole("alert")).toHaveText(t.errors.hexLimit);
  await input.fill(" \n\t");
  await run.click();
  await expect(tool.getByTestId("crc32c-hex")).toHaveText("00000000");
  await mode.selectOption("file");
  await run.click();
  const file = tool.locator("#crc-file");
  await expect(file).toBeFocused();
  await expect(tool.getByRole("alert")).toHaveText(t.errors.fileRequired);
  await file.setInputFiles({
    name: "binary.bin",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(Array.from({ length: 32 }, (_, i) => i)),
  });
  await run.click();
  await expect(tool.getByTestId("crc32-hex")).toHaveText("91267E8A");
  await expect(tool.getByTestId("crc32c-hex")).toHaveText("46DD794E");
  // BOM and CRLF are part of a file's bytes, unlike text-area line normalization.
  await file.setInputFiles({
    name: "bom-crlf.txt",
    mimeType: "text/plain",
    buffer: Buffer.from([239, 187, 191, 65, 13, 10]),
  });
  await run.click();
  await expect(tool.getByTestId("crc-bytes")).toHaveText("6");
  const binaryChecksum = await tool.getByTestId("crc32-hex").textContent();
  await mode.selectOption("hex");
  await input.fill("EF BB BF 41 0D 0A");
  await run.click();
  await expect(tool.getByTestId("crc32-hex")).toHaveText(binaryChecksum!);
  await mode.selectOption("file");
  await file.setInputFiles({
    name: "oversize.bin",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
  });
  await run.click();
  await expect(tool.getByRole("alert")).toHaveText(t.errors.size);
  await expect(file).toBeFocused();
  await expect(output).toHaveCount(0);
  await file.setInputFiles({
    name: "empty.bin",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(0),
  });
  await run.click();
  await expect(tool.getByTestId("crc32-hex")).toHaveText("00000000");
  await expect(tool.getByTestId("crc32c-hex")).toHaveText("00000000");
  await tool.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(file).toBeFocused();
  await expect(file).toHaveValue("");
  await expect(output).toHaveCount(0);
  await tool.getByRole("button", { name: "Load example", exact: true }).click();
  await expect(mode).toHaveValue("text");
  await expect(input).toHaveValue("123456789");
  await expect(input).toBeFocused();
  await run.click();
  await expect(tool.locator("#crc-export")).toHaveValue("report");
  await page.goto("/");
  await page.getByTestId("view-favorites").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId("view-recent").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("Castagnoli");
  await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test("all 12 languages: discovery, mobile results, errors, help and SEO", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale),
      t = m.crc,
      meta = m.tools[id],
      prefix = locale === "en" ? "" : `/${locale}`;
    await page.goto(prefix || "/");
    await page.getByTestId("tool-search").fill(meta.name);
    await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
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
    for (const language of locales)
      await expect(
        page.locator(`link[rel="alternate"][hreflang="${language}"]`),
      ).toHaveAttribute(
        "href",
        `https://www.toolkitpub.com${language === "en" ? "" : "/" + language}${path}`,
      );
    for (const [selector, content] of [
      ['meta[name="description"]', meta.meta.description],
      ['meta[name="keywords"]', meta.meta.keywords],
      ['meta[property="og:title"]', meta.meta.title],
      ['meta[property="og:description"]', meta.meta.description],
      ['meta[property="og:url"]', `https://www.toolkitpub.com${prefix}${path}`],
      ['meta[name="twitter:title"]', meta.meta.title],
      ['meta[name="twitter:description"]', meta.meta.description],
    ])
      await expect(page.locator(selector)).toHaveAttribute("content", content);
    const tool = page.locator(`[data-tool="${id}"]`),
      input = tool.locator("#crc-input"),
      mode = tool.locator("#crc-mode");
    const run = tool.getByRole("button", { name: t.run, exact: true });
    await expect(tool.getByRole("heading", { level: 1 })).toHaveText(meta.name);
    await expect(input).toHaveAccessibleName(t.textInput);
    await expect(input).toHaveAttribute("dir", "ltr");
    await input.fill("123456789");
    await run.click();
    await expect(tool.getByTestId("crc32-hex")).toHaveText("CBF43926");
    await expect(tool.getByTestId("crc32c-hex")).toHaveText("E3069283");
    expect(await tool.getByTestId("tool-output").inputValue()).toContain(
      `${t.bytes}: 9`,
    );
    await tool.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(tool.locator("details")).toHaveAttribute("open", "");
    await expect(tool.getByText(t.help, { exact: true })).toBeVisible();
    await expect(tool.getByText(t.parameters, { exact: true })).toBeVisible();
    await expect(tool.getByText(t.emptyHelp, { exact: true })).toBeVisible();
    expect(await tool.innerText()).not.toMatch(
      /crc\.(errors|help|run)|tools\.crc-calculator/,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath(`${locale}-mobile-results.png`),
      fullPage: true,
    });
    await mode.selectOption("hex");
    await input.fill("0x12");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(t.errors.hex);
    await expect(input).toBeFocused();
    await expect(tool.getByTestId("tool-output")).toHaveCount(0);
    if (locale === "zh")
      await page.screenshot({
        path: info.outputPath("zh-mobile-error.png"),
        fullPage: true,
      });
    await mode.selectOption("file");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(t.errors.fileRequired);
    await expect(tool.locator("#crc-file")).toBeFocused();
  }
});

test("desktop and mobile light/dark themes including Arabic RTL", async ({
  page,
}, info) => {
  await page.goto(path);
  for (const locale of ["en", "ar"])
    for (const width of [1440, 390])
      for (const theme of ["light", "dark"]) {
        await page.setViewportSize({
          width,
          height: width === 390 ? 844 : 900,
        });
        await page.evaluate(
          (value) => localStorage.setItem("theme", value),
          theme,
        );
        await page.goto(`${locale === "en" ? "" : "/" + locale}${path}`);
        const tool = page.locator(`[data-tool="${id}"]`),
          t = messages(locale).crc;
        await expect(page.locator("html")).toHaveClass(new RegExp(theme));
        await tool.locator("#crc-input").fill("123456789");
        await tool.getByRole("button", { name: t.run, exact: true }).click();
        await expect(tool.getByTestId("crc32-hex")).toHaveText("CBF43926");
        await tool.locator("summary").click();
        await expect(tool.locator("details")).toHaveAttribute("open", "");
        await page.evaluate(() => scrollTo(0, 0));
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath(`${locale}-${width}-${theme}.png`),
          fullPage: true,
        });
      }
});
