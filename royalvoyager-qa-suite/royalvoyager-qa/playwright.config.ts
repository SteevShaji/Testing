import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
dotenv.config();

/**
 * RoyalVoyager — Playwright Configuration
 * Captures: screenshots, videos, traces, console logs, network HAR on every failure
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,         // run sequentially so DB state is predictable
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 10_000 },

  reporter: [
    ['html',  { outputFolder: 'reports/html-report', open: 'never' }],
    ['json',  { outputFile: 'reports/results.json' }],
    ['list'],
    // Our custom JIRA reporter — runs after each test
    ['./tests/reporters/jira-reporter.ts'],
  ],

  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    headless: true,
    viewport: { width: 1280, height: 720 },
    actionTimeout: 10_000,
    navigationTimeout: 15_000,

    // ── Evidence collection (all saved to test-results/) ──────────────────
    screenshot: 'only-on-failure',   // PNG on fail
    video:      'retain-on-failure', // WebM on fail
    trace:      'retain-on-failure', // Playwright trace ZIP on fail

    // HAR (network log) — always captured
    recordHar: {
      path: `test-results/network-logs/${Date.now()}.har`,
      mode: 'minimal',
    },
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    // Uncomment for cross-browser coverage:
    // { name: 'firefox',  use: { ...devices['Desktop Firefox'] } },
    // { name: 'webkit',   use: { ...devices['Desktop Safari']  } },
    // { name: 'mobile',   use: { ...devices['Pixel 5']         } },
  ],

  // Spin up dev server automatically when running locally
  webServer: process.env.CI ? undefined : {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
