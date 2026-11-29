import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { locales } from "../src/i18n/config";

const id = "cache-control-analyzer";
const path = `/tools/${id}`;
const example = "public, max-age=300, s-maxage=3600, stale-while-revalidate=60";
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

test("discovery, response semantics, quoted values, exact export, validation and clear", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByTestId("tool-search").fill("CDN cache");
  await page.getByTestId(`favorite-${id}`).click();
  await page.getByTestId(`tool-card-${id}`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(
    page.locator('[data-slot="sidebar-container"] a[aria-current="page"]'),
  ).toHaveAttribute("href", path);
  const tool = page.locator(`[data-tool="${id}"]`);
  const input = tool.getByLabel("Cache-Control response value", {
    exact: true,
  });
  const output = tool.getByLabel("Parsed details (JSON)", { exact: true });
  const run = tool.getByRole("button", { name: "Analyze", exact: true });
  await tool.getByRole("button", { name: "Load example" }).click();
  await run.focus();
  await page.keyboard.press("Enter");
  await expect(tool.getByTestId("browser-lifetime")).toHaveText("300 seconds");
  await expect(tool.getByTestId("shared-lifetime")).toHaveText("3600 seconds");
  await expect(tool.getByTestId("normalized-header")).toHaveText(example);
  const expected = JSON.stringify(
    {
      normalized: example,
      directives: [
        { name: "public", value: null, quoted: false },
        { name: "max-age", value: "300", quoted: false },
        { name: "s-maxage", value: "3600", quoted: false },
        { name: "stale-while-revalidate", value: "60", quoted: false },
      ],
      declaredLifetimeSeconds: { browser: "300", shared: "3600" },
    },
    null,
    2,
  );
  await expect(output).toHaveValue(expected);
  await tool.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(tool.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    expected,
  );
  const saving = page.waitForEvent("download");
  await tool.getByRole("button", { name: "Download", exact: true }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe("cache-control.json");
  expect(readFileSync((await file.path())!, "utf8")).toBe(expected);
  await input.fill(
    'Cache-Control: private="Set-Cookie, Authorization", no-cache, no-store, max-age=0',
  );
  await expect(output).toHaveCount(0);
  await run.click();
  await expect(
    tool.getByText("no-cache permits storage", { exact: false }),
  ).toBeVisible();
  await expect(
    tool.getByText("no-store forbids storing", { exact: false }),
  ).toBeVisible();
  const parsed = JSON.parse(await output.inputValue());
  expect(parsed.directives[0]).toEqual({
    name: "private",
    value: "Set-Cookie, Authorization",
    quoted: true,
  });
  expect(parsed.declaredLifetimeSeconds).toEqual({ browser: "0", shared: "0" });
  await expect(tool.getByRole("status")).toBeEmpty();
  await input.fill(
    'public, private, max-age=1, max-age=2, s-maxage=3, x-note="a,b"',
  );
  await run.click();
  await expect(tool.getByTestId("browser-lifetime")).toHaveText(
    "Ambiguous: repeated lifetime directive.",
  );
  await expect(tool.getByTestId("shared-lifetime")).toHaveText("3 seconds");
  await expect(
    tool.getByText("public and private appear together.", { exact: false }),
  ).toBeVisible();
  expect(JSON.parse(await output.inputValue()).directives).toHaveLength(6);
  for (const [value, message] of [
    ["", "Enter at least one directive."],
    ["max-age=-1", "requires non-negative integer seconds"],
    ["public=1", "does not accept a value"],
    ["private=Set-Cookie", "must be quoted"],
    ['x="unterminated', "Invalid field syntax"],
    ["no-store\npublic", "Invalid field syntax"],
    ["x".repeat(20001), "Input exceeds 20,000"],
    [Array(101).fill("public").join(","), "Input exceeds 100 directives"],
  ]) {
    await input.fill(value);
    await expect(output).toHaveCount(0);
    await run.click();
    await expect(tool.getByRole("alert")).toContainText(message);
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAttribute(
      "aria-describedby",
      "cache-control-hint cache-control-error",
    );
  }
  await input.fill('x="' + "a".repeat(19996) + '"');
  await expect(tool.getByRole("alert")).toHaveCount(0);
  const started = Date.now();
  await run.click();
  expect((await input.boundingBox())!.height).toBeLessThanOrEqual(320);
  expect((await output.boundingBox())!.height).toBeLessThanOrEqual(384);
  expect(
    (await tool.getByTestId("normalized-header").boundingBox())!.height,
  ).toBeLessThanOrEqual(160);
  const maxOutput = JSON.parse(await output.inputValue());
  expect(maxOutput.directives[0].value.length).toBe(19996);
  await info.attach("limit-metrics.json", {
    body: JSON.stringify({
      inputUnits: 20000,
      interactionMilliseconds: Date.now() - started,
      outputUnits: (await output.inputValue()).length,
    }),
    contentType: "application/json",
  });
  await input.fill("max-age=9007199254740993123456789");
  await run.click();
  await expect(tool.getByTestId("browser-lifetime")).toHaveText(
    "9007199254740993123456789 seconds",
  );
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
  await dialog.getByRole("textbox").fill("s-maxage");
  await dialog.locator(`a[href="${path}"]`).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(dialog).toBeHidden();
});

test("all 12 mobile languages: search, success, failure, recovery, SEO and RTL", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of locales) {
    const messages = JSON.parse(
      readFileSync(
        `src/i18n/messages/cache-control-additions/${locale}.json`,
        "utf8",
      ),
    );
    const labels = messages.cacheControl,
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
    await input.fill("max-age=60, s-maxage=120, no-cache, no-store");
    await run.click();
    await expect(tool.getByTestId("browser-lifetime")).toHaveText(
      labels.secondsValue.replace("{value}", "60"),
    );
    await expect(tool.getByTestId("shared-lifetime")).toHaveText(
      labels.secondsValue.replace("{value}", "120"),
    );
    await expect(
      tool.getByText(labels.notes["no-cache"], { exact: true }),
    ).toBeVisible();
    await expect(
      tool.getByText(labels.notes["no-store"], { exact: true }),
    ).toBeVisible();
    expect(JSON.parse(await output.inputValue()).directives).toHaveLength(4);
    await input.fill("max-age=-1");
    await run.click();
    await expect(tool.getByRole("alert")).toHaveText(
      labels.errors.seconds.replace("{position}", "11"),
    );
    await expect(input).toBeFocused();
    await expect(output).toHaveCount(0);
    await input.fill('private="Set-Cookie, Authorization", max-age=0');
    await run.click();
    await expect(tool.getByRole("alert")).toHaveCount(0);
    await expect(
      tool.getByText(labels.notes["private-fields"], { exact: true }),
    ).toBeVisible();
    expect(await tool.innerText()).not.toMatch(
      /cacheControl\.|tools\.cache-control-analyzer\./,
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

test("desktop and mobile light/dark themes including RTL", async ({
  page,
}, info) => {
  for (const locale of ["en", "ar"]) {
    const labels = JSON.parse(
      readFileSync(
        `src/i18n/messages/cache-control-additions/${locale}.json`,
        "utf8",
      ),
    ).cacheControl;
    await page.goto(`${locale === "en" ? "" : `/${locale}`}${path}`);
    const tool = page.locator(`[data-tool="${id}"]`);
    await tool.getByLabel(labels.data).fill(example);
    await tool.getByRole("button", { name: labels.run, exact: true }).click();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ["light", "dark"]) {
        const themeLabels = JSON.parse(
          readFileSync(`src/i18n/messages/${locale}.json`, "utf8"),
        ).theme;
        await page.getByRole("button", { name: "Toggle theme" }).click();
        await page
          .getByRole("menuitem", { name: themeLabels[theme], exact: true })
          .click();
        await expect(page.getByRole("menu")).toBeHidden();
        await expect(page.locator("html")).toHaveClass(
          new RegExp(`\\b${theme}\\b`),
        );
        await tool.getByLabel(labels.data).fill(example);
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
