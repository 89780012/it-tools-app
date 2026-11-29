import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
const port = 14229;
const preview = `http://127.0.0.1:${port}`;
export default defineConfig({
  ...base,
  testMatch: "ini-json-converter.spec.ts",
  timeout: 60_000,
  outputDir: "test-results/ini/runs",
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/ini/results.json" }],
    ["html", { outputFolder: "test-results/ini/report", open: "never" }],
  ],
  use: { ...base.use, baseURL: preview },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: preview,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
