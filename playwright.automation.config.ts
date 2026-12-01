import { defineConfig } from '@playwright/test'
import base from './playwright.config'

const port = 14280
const externalBaseURL = process.env.BROWSER_BASE_URL
const baseURL = externalBaseURL || `http://127.0.0.1:${port}`
export default defineConfig({
  ...base,
  timeout: 120_000,
  outputDir: 'test-results/automation/runs',
  reporter: [
    ['list'],
    ['json', { outputFile: 'test-results/automation/results.json' }],
  ],
  use: { ...base.use, baseURL },
  webServer: externalBaseURL ? undefined : {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
