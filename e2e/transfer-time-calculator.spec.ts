import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";
const id = "transfer-time-calculator",
  path = `/tools/${id}`;
const messages = (locale: string) =>
  JSON.parse(
    readFileSync(
      `src/i18n/messages/transfer-time-additions/${locale}.json`,
      "utf8",
    ),
  );

test("transfer estimate, keyboard, copy/download, errors and saved discovery", async ({
  page,
}, info) => {
  const t = messages("en").transferTime,
    errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByTestId("tool-search").fill("download bandwidth");
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(
    page.locator('[data-slot="sidebar-container"] a[aria-current="page"]'),
  ).toHaveAttribute("href", path);
  const tool = page.locator(`[data-tool="${id}"]`),
    size = tool.locator("#transfer-size"),
    rate = tool.locator("#transfer-rate"),
    efficiency = tool.locator("#transfer-efficiency");
  const sizeUnit = tool.locator("#transfer-size-unit"),
    rateUnit = tool.locator("#transfer-rate-unit");
  const run = tool.getByRole("button", { name: t.run, exact: true }),
    output = tool.getByTestId("tool-output");
  await run.click();
  await expect(tool.getByRole("alert")).toHaveText(t.errors.required);
  await expect(size).toBeFocused();
  await expect(size).toHaveAttribute("aria-invalid", "true");
  await tool.getByRole("button", { name: "Load example", exact: true }).click();
  await expect(size).toHaveValue("1");
  await expect(size).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(tool.getByTestId("transfer-seconds")).toHaveText("107.3741824");
  await expect(tool.getByTestId("transfer-exactSeconds")).toHaveText(
    "8388608/78125",
  );
  await expect(tool.getByTestId("transfer-effective")).toHaveText("80 Mbps");
  await expect(tool.getByTestId("transfer-duration")).toHaveText(
    "0 d 0 h 1 min 47.375 s",
  );
  const report = await output.inputValue();
  expect(report).toContain(
    "Data size: 1 GiB\nLink speed: 100 Mbps\nEffective utilization (%): 80%",
  );
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    report,
  );
  const pending = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("transfer-time-report.txt");
  expect(readFileSync((await download.path())!, "utf8")).toBe(report);
  await page.screenshot({
    path: info.outputPath("en-desktop-results.png"),
    fullPage: true,
  });
  await efficiency.fill("100");
  await expect(output).toHaveCount(0);
  await sizeUnit.selectOption("MB");
  await rate.fill("1");
  await rateUnit.selectOption("MB/s");
  await run.click();
  await expect(tool.getByTestId("transfer-seconds")).toHaveText("1");
  await rateUnit.selectOption("Mbps");
  await run.click();
  await expect(tool.getByTestId("transfer-seconds")).toHaveText("8");
  await sizeUnit.selectOption("MiB");
  await run.click();
  await expect(tool.getByTestId("transfer-seconds")).toHaveText("8.388608");
  await sizeUnit.selectOption("b");
  await rateUnit.selectOption("bps");
  await rate.fill("3");
  await run.click();
  await expect(tool.getByTestId("transfer-seconds")).toHaveText(
    "≈ 0.333333333333",
  );
  await expect(tool.getByTestId("transfer-exactSeconds")).toHaveText("1/3");
  await expect(tool.getByTestId("transfer-duration")).toHaveText(
    "0 d 0 h 0 min 0.334 s",
  );
  await size.fill("0.000000000000000000000000000001");
  await run.click();
  await expect(tool.getByTestId("transfer-seconds")).toHaveText("≈ 0");
  await expect(tool.getByTestId("transfer-duration")).toHaveText(
    "0 d 0 h 0 min 0.001 s",
  );
  for (const [field, value, code] of [
    ["size", "-1", "format"],
    ["size", "1e3", "format"],
    ["size", "1,5", "format"],
    ["size", "١", "format"],
    ["size", "1".repeat(61), "limit"],
    ["rate", "0", "positive"],
    ["efficiency", "0", "efficiency"],
    ["efficiency", "100.1", "efficiency"],
  ]) {
    await size.fill("1");
    await rate.fill("1");
    await efficiency.fill("100");
    const input = tool.locator(`#transfer-${field}`);
    await input.fill(value);
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(t.errors[code]);
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(output).toHaveCount(0);
  }
  await tool.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(size).toHaveValue("");
  await expect(size).toBeFocused();
  await expect(sizeUnit).toHaveValue("MiB");
  await expect(rate).toHaveValue("100");
  await expect(efficiency).toHaveValue("100");
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await size.fill("0");
  await run.click();
  await expect(tool.getByTestId("transfer-exactSeconds")).toHaveText("0");
  await page.goto("/");
  await page.getByTestId("view-favorites").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId("view-recent").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("throughput");
  await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  expect(errors).toEqual([]);
});

test("all 12 languages: mobile search, success, errors, help and full SEO", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const m = messages(locale),
      t = m.transferTime,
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
      size = tool.locator("#transfer-size"),
      rate = tool.locator("#transfer-rate"),
      efficiency = tool.locator("#transfer-efficiency");
    const run = tool.getByRole("button", { name: t.run, exact: true });
    await expect(tool.getByRole("heading", { level: 1 })).toHaveText(meta.name);
    for (const key of ["size", "rate", "efficiency"]) {
      await expect(tool.locator(`#transfer-${key}`)).toHaveAccessibleName(
        t[key],
      );
      await expect(tool.locator(`#transfer-${key}`)).toHaveAttribute(
        "dir",
        "ltr",
      );
    }
    await size.fill("1");
    await tool.locator("#transfer-size-unit").selectOption("GiB");
    await efficiency.fill("80");
    await run.click();
    await expect(tool.getByTestId("transfer-seconds")).toHaveText(
      "107.3741824",
    );
    await expect(tool.getByTestId("transfer-effective")).toHaveText("80 Mbps");
    expect(await tool.getByTestId("tool-output").inputValue()).toContain(
      `${t.size}: 1 GiB`,
    );
    await tool.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(tool.locator("details")).toHaveAttribute("open", "");
    for (const key of [
      "unitsHelp",
      "efficiencyHelp",
      "roundingHelp",
      "scopeHelp",
    ])
      await expect(
        tool.locator("details").getByText(t[key], { exact: true }),
      ).toBeVisible();
    expect(await tool.innerText()).not.toMatch(
      /transferTime\.|tools\.transfer-time-calculator/,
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
    await size.fill("-1");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(t.errors.format);
    await expect(size).toBeFocused();
    await expect(tool.getByTestId("tool-output")).toHaveCount(0);
    if (locale === "zh")
      await page.screenshot({
        path: info.outputPath("zh-mobile-error.png"),
        fullPage: true,
      });
    await size.fill("1");
    await rate.fill("0");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(t.errors.positive);
    await expect(rate).toBeFocused();
    await rate.fill("100");
    await efficiency.fill("101");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(t.errors.efficiency);
    await expect(efficiency).toBeFocused();
  }
});

test("desktop/mobile light/dark themes including Arabic RTL and long durations", async ({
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
        await expect(page.locator("html")).toHaveClass(new RegExp(theme));
        const tool = page.locator(`[data-tool="${id}"]`),
          t = messages(locale).transferTime;
        await tool
          .locator("#transfer-size")
          .fill(width === 390 ? "9".repeat(60) : "1");
        await tool.locator("#transfer-size-unit").selectOption("GiB");
        await tool.getByRole("button", { name: t.run, exact: true }).click();
        await expect(tool.getByTestId("transfer-seconds")).toHaveAttribute(
          "dir",
          "ltr",
        );
        await expect(tool.getByTestId("transfer-exactSeconds")).toBeVisible();
        await tool.locator("summary").click();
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
