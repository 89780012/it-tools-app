import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";
const id = "luhn-checker";
const path = `/tools/${id}`;
let errors: string[];
let requests: string[];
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

test("discovery, batch validation, generation, exact copy/download, errors and clear", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("tool-search").fill("check digit");
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(
    page.locator('[data-slot="sidebar-container"] a[aria-current="page"]'),
  ).toHaveAttribute("href", path);
  const tool = page.locator(`[data-tool="${id}"]`);
  const input = tool.getByLabel("Numbers, one per line", { exact: true });
  const output = tool.getByLabel("Results (TSV)", { exact: true });
  const run = tool.getByRole("button", { name: "Calculate", exact: true });
  const mode = tool.getByLabel("Operation");
  await tool.getByRole("button", { name: "Load example" }).click();
  await run.focus();
  await page.keyboard.press("Enter");
  const expected =
    "Line\tNumber\tActual check digit\tExpected check digit\tChecksum\n1\t79927398713\t3\t3\tPass\n2\t79927398714\t4\t3\tFail\n3\t00000000\t0\t0\tPass";
  await expect(output).toHaveValue(expected);
  await expect(
    tool.getByText("Checked: 3; passed: 2; failed: 1"),
  ).toBeVisible();
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    expected,
  );
  const saving = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe("luhn-results.tsv");
  expect(readFileSync((await file.path())!, "utf8")).toBe(expected);
  await mode.selectOption("generate");
  await expect(output).toHaveCount(0);
  await tool.getByRole("button", { name: "Load example" }).click();
  await run.click();
  await expect(output).toHaveValue(
    "Line\tNumber\tCheck digit\tCompleted number\n1\t7992739871\t3\t79927398713\n2\t123456781234567\t0\t1234567812345670\n3\t0000\t0\t00000",
  );
  const generated = await output.inputValue();
  const savingGenerated = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  expect(readFileSync((await (await savingGenerated).path())!, "utf8")).toBe(
    generated,
  );
  await expect(tool.getByRole("status")).toBeEmpty();
  for (const [value, error] of [
    ["", "Enter at least one number."],
    ["00\n\n12a", "Line 3: Use ASCII digits"],
    ["１２３", "Line 1: Use ASCII digits"],
    ["1".repeat(64), "Line 1: Generation requires"],
    ["0".repeat(100001), "Input exceeds 100,000"],
    [
      Array.from({ length: 2001 }, () => "00").join("\n"),
      "Line 2001: Input exceeds 2,000",
    ],
  ]) {
    await input.fill(value);
    await expect(output).toHaveCount(0);
    await run.click();
    await expect(tool.getByRole("alert")).toContainText(error);
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAttribute(
      "aria-describedby",
      "luhn-hint luhn-error",
    );
  }
  await mode.selectOption("validate");
  await input.fill("1");
  await run.click();
  await expect(tool.getByRole("alert")).toContainText(
    "Line 1: Validation requires",
  );
  await input.fill("\n00-00\n79927398714");
  await run.click();
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await expect(output).toHaveValue(
    "Line\tNumber\tActual check digit\tExpected check digit\tChecksum\n2\t0000\t0\t0\tPass\n3\t79927398714\t4\t3\tFail",
  );
  await input.fill(
    Array.from({ length: 2000 }, () => "79927398713").join("\n"),
  );
  const started = Date.now();
  await run.click();
  await expect(
    tool.getByText("Checked: 2000; passed: 2000; failed: 0"),
  ).toBeVisible();
  const batchOutput = await output.inputValue();
  expect(batchOutput.split("\n")).toHaveLength(2001);
  expect(batchOutput).toContain("2000\t79927398713\t3\t3\tPass");
  await test.info().attach("batch-metrics.json", {
    body: JSON.stringify({
      records: 2000,
      interactionMilliseconds: Date.now() - started,
      outputCharacters: batchOutput.length,
    }),
    contentType: "application/json",
  });
  await tool.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(mode).toHaveValue("validate");
  await expect(output).toHaveCount(0);
  await page.goto("/");
  await page.getByTestId("view-favorites").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId("view-recent").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("Luhn");
  await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(dialog).toBeHidden();
});

test("12 mobile languages, localized search, validation, generation, errors, SEO and RTL", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = JSON.parse(
      readFileSync(`src/i18n/messages/luhn-additions/${locale}.json`, "utf8"),
    );
    const labels = messages.luhn,
      meta = messages.tools[id];
    const home = locale === "en" ? "/" : `/${locale}`;
    const route = `${locale === "en" ? "" : `/${locale}`}${path}`;
    await page.goto(home);
    await page.getByTestId("tool-search").fill(meta.name);
    await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`${route}$`));
    await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveAttribute(
      "dir",
      locale === "ar" ? "rtl" : "ltr",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://www.toolkitpub.com${route}`,
    );
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(12);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      meta.meta.description,
    );
    const tool = page.locator(`[data-tool="${id}"]`);
    await expect(tool.getByRole("heading", { level: 1 })).toHaveText(meta.name);
    const input = tool.getByLabel(labels.data, { exact: true });
    const output = tool.getByLabel(labels.output, { exact: true });
    const run = tool.getByRole("button", { name: labels.run, exact: true });
    await input.fill("79927398713\n79927398714\n0000");
    await run.click();
    await expect(output).toHaveValue(
      [
        `${labels.lineHeader}\t${labels.numberHeader}\t${labels.actualHeader}\t${labels.expectedHeader}\t${labels.statusHeader}`,
        `1\t79927398713\t3\t3\t${labels.valid}`,
        `2\t79927398714\t4\t3\t${labels.invalid}`,
        `3\t0000\t0\t0\t${labels.valid}`,
      ].join("\n"),
    );
    await input.fill("00\nabc");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(
      `${labels.line.replace("{line}", "2")} ${labels.syntax}`,
    );
    await expect(input).toBeFocused();
    await expect(output).toHaveCount(0);
    await tool.getByLabel(labels.mode).selectOption("generate");
    await input.fill("7992739871\n0");
    await run.click();
    await expect(output).toHaveValue(
      [
        `${labels.lineHeader}\t${labels.numberHeader}\t${labels.digitHeader}\t${labels.completedHeader}`,
        "1\t7992739871\t3\t79927398713",
        "2\t0\t0\t00",
      ].join("\n"),
    );
    await expect(tool.getByRole("alert")).toHaveCount(0);
    expect(await tool.innerText()).not.toMatch(/luhn\.|tools\.luhn-checker\./);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    if (locale === "zh" || locale === "ar")
      await page.screenshot({
        path: info.outputPath(`${locale}-mobile.png`),
        fullPage: true,
      });
  }
});

test("desktop and mobile in light and dark themes", async ({ page }, info) => {
  await page.goto(path);
  const tool = page.locator(`[data-tool="${id}"]`);
  const resources = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .filter((entry) => entry.name.endsWith(".js"))
      .map((entry) => ({
        url: new URL(entry.name).pathname,
        bytes: (entry as PerformanceResourceTiming).decodedBodySize,
      })),
  );
  await info.attach("script-resources.json", {
    body: JSON.stringify(resources),
    contentType: "application/json",
  });
  await tool.getByRole("button", { name: "Load example" }).click();
  await tool.getByRole("button", { name: "Calculate", exact: true }).click();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light", "Dark"]) {
      await page.getByRole("button", { name: "Toggle theme" }).click();
      await page.getByRole("menuitem", { name: theme, exact: true }).click();
      await expect(page.getByRole("menu")).toBeHidden();
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${theme.toLowerCase()}\\b`),
      );
      await expect(tool.getByLabel("Results (TSV)")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
      await page.screenshot({
        path: info.outputPath(`${theme.toLowerCase()}-${width}.png`),
        fullPage: true,
      });
    }
  }
});
