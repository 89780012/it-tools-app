import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";

const id = "iso-duration-converter";
const path = `/tools/${id}`;
const example = "P2DT3H4M5.25S";
const exampleResult = {
  duration: example,
  totalSeconds: "183845.25",
  totalMilliseconds: "183845250",
  components: {
    negative: false,
    days: "2",
    hours: "3",
    minutes: "4",
    seconds: "5.25",
  },
};
const messagesFor = (locale: string) =>
  JSON.parse(
    readFileSync(
      `src/i18n/messages/iso-duration-additions/${locale}.json`,
      "utf8",
    ),
  );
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

test("discovery, keyboard conversion, exact exports, boundaries, validation and saved tools", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByTestId("tool-search").fill("microseconds");
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(
    page.locator('[data-slot="sidebar-container"] a[aria-current="page"]'),
  ).toHaveAttribute("href", path);
  const tool = page.locator(`[data-tool="${id}"]`);
  const input = tool.locator("#duration-input");
  const mode = tool.getByLabel("Conversion direction");
  const output = tool.getByLabel("Conversion details (JSON)", { exact: true });
  const run = tool.getByRole("button", { name: "Convert", exact: true });
  await tool.getByRole("button", { name: "Load example" }).click();
  await expect(input).toHaveValue(example);
  await input.focus();
  await page.keyboard.press("Enter");
  await expect(tool.getByTestId("duration-duration")).toHaveText(example);
  await expect(tool.getByTestId("duration-totalSeconds")).toHaveText(
    "183845.25",
  );
  await expect(tool.getByTestId("duration-totalMilliseconds")).toHaveText(
    "183845250",
  );
  const expected = JSON.stringify(exampleResult, null, 2);
  await expect(output).toHaveValue(expected);
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    expected,
  );
  const downloading = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("duration.json");
  expect(readFileSync((await download.path())!, "utf8")).toBe(expected);
  await input.fill("P2W");
  await expect(output).toHaveCount(0);
  await run.click();
  await expect(tool.getByTestId("duration-duration")).toHaveText("P14D");
  await expect(tool.getByRole("status")).toBeEmpty();
  await input.fill("-PT90M0,000001S");
  await run.click();
  await expect(tool.getByTestId("duration-duration")).toHaveText(
    "-PT1H30M0.000001S",
  );
  expect(JSON.parse(await output.inputValue())).toMatchObject({
    totalSeconds: "-5400.000001",
    totalMilliseconds: "-5400000.001",
    components: { negative: true },
  });
  for (const [value, message] of [
    ["", "Enter a duration"],
    ["P1M", "calendar months"],
    ["PT1.1234567S", "Invalid duration"],
    ["P1W2D", "Invalid duration"],
    ["P1DT", "Invalid duration"],
    ["PT1S".padEnd(201, " "), "exceeds 200"],
    ["PT1000000000000000000000000S", "less than 10²⁴"],
  ]) {
    await input.fill(value);
    await expect(output).toHaveCount(0);
    await run.click();
    await expect(tool.getByRole("alert")).toContainText(message);
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAttribute(
      "aria-describedby",
      "duration-hint duration-error",
    );
  }
  await mode.selectOption("seconds");
  await expect(input).toHaveValue("");
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await tool.getByRole("button", { name: "Load example" }).click();
  await expect(input).toHaveValue("183845.25");
  await run.click();
  await expect(output).toHaveValue(expected);
  for (const [value, duration] of [
    ["-0.000001", "-PT0.000001S"],
    ["-0.000000", "PT0S"],
    ["9007199254740993.000001", "P104249991374DT7H36M33.000001S"],
  ]) {
    await input.fill(value);
    await run.click();
    await expect(tool.getByTestId("duration-duration")).toHaveText(duration);
  }
  const maximum = "999999999999999999999999.999999";
  const started = Date.now();
  await input.fill(maximum);
  await run.click();
  const result = JSON.parse(await output.inputValue());
  expect(result.totalSeconds).toBe(maximum);
  expect(result.totalMilliseconds).toBe("999999999999999999999999999.999");
  await info.attach("boundary-metrics.json", {
    body: JSON.stringify({
      interactionMilliseconds: Date.now() - started,
      outputUnits: (await output.inputValue()).length,
    }),
    contentType: "application/json",
  });
  for (const value of ["1e3", "1,5", "1.1234567"]) {
    await input.fill(value);
    await run.click();
    await expect(tool.getByRole("alert")).toContainText(
      "plain decimal seconds",
    );
    await expect(output).toHaveCount(0);
  }
  await input.fill("1".padEnd(200, " "));
  await run.click();
  await expect(tool.getByTestId("duration-duration")).toHaveText("PT1S");
  await tool.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(output).toHaveCount(0);
  await expect(tool.getByRole("alert")).toHaveCount(0);
  await page.goto("/");
  await page.getByTestId("view-favorites").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.getByTestId("view-recent").click();
  await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("ISO duration");
  await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test("all 12 mobile languages: localized search, both directions, every error, SEO and RTL", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = messagesFor(locale),
      labels = messages.isoDuration,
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
    const input = tool.getByLabel(labels.durationInput, { exact: true });
    const run = tool.getByRole("button", { name: labels.run, exact: true });
    const output = tool.getByLabel(labels.output, { exact: true });
    await input.fill(example);
    await run.click();
    expect(JSON.parse(await output.inputValue())).toEqual(exampleResult);
    for (const [value, key] of [
      ["", "empty"],
      ["P1Y", "calendar"],
      ["PT1H2H", "durationSyntax"],
      ["x".repeat(201), "inputLimit"],
      ["P999999999999999999999999D", "range"],
    ]) {
      await input.fill(value);
      await run.click();
      await expect(tool.getByRole("alert")).toHaveText(labels.errors[key]);
      await expect(input).toBeFocused();
      await expect(output).toHaveCount(0);
    }
    await tool.getByLabel(labels.mode).selectOption("seconds");
    const seconds = tool.getByLabel(labels.secondsInput, { exact: true });
    await seconds.fill("1e3");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(
      labels.errors.secondsSyntax,
    );
    await seconds.fill("183845.25");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveCount(0);
    expect(JSON.parse(await output.inputValue())).toEqual(exampleResult);
    await expect(seconds).toHaveAttribute("dir", "ltr");
    expect(await tool.innerText()).not.toMatch(
      /isoDuration\.|tools\.iso-duration-converter\.|workbench\./,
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

test("desktop and mobile in light and dark themes, including Arabic RTL", async ({
  page,
}, info) => {
  for (const locale of ["en", "ar"]) {
    const labels = messagesFor(locale).isoDuration;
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
        await tool.getByLabel(labels.durationInput).fill(example);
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
