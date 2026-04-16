/**
 * Fixtures — RoyalVoyager
 *
 * Reusable setup: authenticated browser contexts.
 * Tests that need a logged-in user use these instead of logging in manually each time.
 */

import { test as base, BrowserContext, Page } from '@playwright/test';
import { LoginModal } from '../pages/index';
import path from 'path';
import fs from 'fs';

// State storage paths (saves session cookies)
const AUTH_DIR       = path.join(__dirname, '../../.auth');
const ADMIN_STATE    = path.join(AUTH_DIR, 'admin.json');
const USER_STATE     = path.join(AUTH_DIR, 'user.json');

// Ensure .auth directory exists
if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });

// ─── Types ──────────────────────────────────────────────────────────────────
type RoyalVoyagerFixtures = {
  adminPage:    Page;
  userPage:     Page;
  consoleErrors: string[];
};

// ─── Extended test with fixtures ────────────────────────────────────────────
export const test = base.extend<RoyalVoyagerFixtures>({

  // Logged-in admin page
  adminPage: async ({ browser }, use) => {
    let context: BrowserContext;

    if (fs.existsSync(ADMIN_STATE)) {
      // Reuse saved session — no need to log in again
      context = await browser.newContext({ storageState: ADMIN_STATE });
    } else {
      // Fresh login, then save state
      context = await browser.newContext();
      const page = await context.newPage();
      const loginModal = new LoginModal(page);
      await page.goto('/');
      await loginModal.loginAs('admin');
      await page.waitForURL(/dashboard/, { timeout: 10_000 });
      await context.storageState({ path: ADMIN_STATE });
      await page.close();
    }

    const page = await context.newPage();
    await use(page);
    await context.close();
  },

  // Logged-in regular user page
  userPage: async ({ browser }, use) => {
    let context: BrowserContext;

    if (fs.existsSync(USER_STATE)) {
      context = await browser.newContext({ storageState: USER_STATE });
    } else {
      context = await browser.newContext();
      const page = await context.newPage();
      const loginModal = new LoginModal(page);
      await page.goto('/');
      await loginModal.loginAs('user');
      await page.waitForURL(/dashboard/, { timeout: 10_000 });
      await context.storageState({ path: USER_STATE });
      await page.close();
    }

    const page = await context.newPage();
    await use(page);
    await context.close();
  },

  // Collect browser console errors during a test
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(`[${msg.type()}] ${msg.text()}`);
    });
    page.on('pageerror', err => errors.push(`[pageerror] ${err.message}`));
    await use(errors);
  },
});

export { expect } from '@playwright/test';
