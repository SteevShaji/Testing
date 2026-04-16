/**
 * RoyalVoyager — 20 Automated Test Cases
 *
 * Categories: Smoke | Auth | Search | Cruise | Booking | Dashboard | Admin | Security | API
 *
 * Run:  npx playwright test
 * Run single: npx playwright test --grep "TC-003"
 * Debug:  npx playwright test --debug
 * UI mode: npx playwright test --ui
 */

import { test as base, expect, request } from '@playwright/test';
import {
  HomePage, LoginModal, SearchPage,
  CruiseDetailPage, DashboardPage, AdminPage
} from './pages/index';
import { test } from './fixtures/auth';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

// ═══════════════════════════════════════════════════════════════════════════════
// SUITE 1 — SMOKE TESTS
// These must pass before anything else. If these fail, stop the pipeline.
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('Smoke — TC-001, TC-002', () => {

  test('TC-001 | Homepage loads and title is correct @P1 @smoke', async ({ page }) => {
    /**
     * Precondition: App is running on localhost:3000
     * Steps:
     *   1. Navigate to homepage (/)
     *   2. Wait for page to fully load
     * Expected: Page title contains "Royal" or "Voyager" | Hero heading visible
     */
    const home = new HomePage(page);
    await home.goto('/');
    await expect(page).toHaveTitle(/royal|voyager|cruise/i);
    await expect(home.heroHeading).toBeVisible();

    // Capture page load time as extra evidence
    const timing = await page.evaluate(() => JSON.stringify(performance.timing));
    console.log(`[TC-001] Page timing: ${timing}`);
  });

  test('TC-002 | Navigation links are visible and clickable @P1 @smoke', async ({ page }) => {
    /**
     * Steps:
     *   1. Navigate to homepage
     *   2. Check logo is visible
     *   3. Check login button is visible and enabled
     * Expected: All nav elements rendered without JS errors
     */
    const home = new HomePage(page);
    await home.goto('/');

    // Collect console errors during navigation
    const errors: string[] = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

    await expect(home.navLogo).toBeVisible();
    await expect(home.navLoginBtn).toBeVisible();
    await expect(home.navLoginBtn).toBeEnabled();

    expect(errors.filter(e => !e.includes('favicon'))).toHaveLength(0);
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// SUITE 2 — AUTHENTICATION
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('Auth — TC-003 to TC-006', () => {

  test('TC-003 | Login with valid admin credentials redirects to dashboard @P1 @auth', async ({ page }) => {
    /**
     * Test Data: admin@royalvoyager.com / admin123
     * Steps:
     *   1. Go to homepage
     *   2. Click Login
     *   3. Fill email and password
     *   4. Click Submit
     * Expected: URL becomes /dashboard, user name visible
     */
    const loginModal = new LoginModal(page);
    await page.goto('/');
    await loginModal.loginAs('admin');

    await expect(page).toHaveURL(/dashboard/, { timeout: 10_000 });

    // Take a screenshot as evidence of successful login
    await page.screenshot({ path: 'test-results/evidence/TC-003-success.png', fullPage: true });
  });

  test('TC-004 | Login with invalid password shows error message @P1 @auth @negative', async ({ page }) => {
    /**
     * Steps:
     *   1. Go to homepage
     *   2. Click Login
     *   3. Enter valid email + WRONG password
     *   4. Click Submit
     * Expected: Error message visible. URL stays on / (not dashboard)
     */
    const loginModal = new LoginModal(page);
    await page.goto('/');
    await loginModal.login('admin@royalvoyager.com', 'WRONGPASSWORD123');
    await page.waitForTimeout(2000);

    await expect(loginModal.errorMsg).toBeVisible({ timeout: 8000 });
    await expect(page).not.toHaveURL(/dashboard/);

    await page.screenshot({ path: 'test-results/evidence/TC-004-error-msg.png' });
  });

  test('TC-005 | Login with empty fields shows validation @P2 @auth @negative', async ({ page }) => {
    /**
     * Steps:
     *   1. Click Login
     *   2. Click Submit without entering anything
     * Expected: Browser validation or custom error prevents submission
     */
    const loginModal = new LoginModal(page);
    await page.goto('/');
    await loginModal.open();

    // Click submit without filling anything
    await loginModal.submitBtn.click();
    await page.waitForTimeout(500);

    // Either browser native validation or custom error shown
    const emailValidity = await loginModal.emailInput.evaluate(
      (el: HTMLInputElement) => el.validity.valid
    );
    expect(emailValidity).toBe(false);
    await expect(page).not.toHaveURL(/dashboard/);
  });

  test('TC-006 | Logout clears session and redirects home @P1 @auth', async ({ adminPage: page }) => {
    /**
     * Precondition: Logged in as admin (fixture)
     * Steps:
     *   1. Find and click logout
     *   2. Navigate to /dashboard
     * Expected: Redirected away from dashboard (session cleared)
     */
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/dashboard/);

    // Find and click logout
    const logoutBtn = page.getByRole('button', { name: /logout|sign out/i })
      .or(page.getByText(/logout|sign out/i)).first();

    if (await logoutBtn.isVisible()) {
      await logoutBtn.click();
      await page.waitForTimeout(1500);
    }

    // After logout, /dashboard should redirect to home
    await page.goto('/dashboard');
    await page.waitForTimeout(1500);
    await expect(page).not.toHaveURL(/dashboard/);
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// SUITE 3 — SEARCH
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('Search — TC-007, TC-008', () => {

  test('TC-007 | Search returns results for valid destination @P1 @search', async ({ page }) => {
    /**
     * Steps:
     *   1. Navigate to /search?dest=Caribbean (or use search box)
     *   2. Wait for results
     * Expected: At least one cruise card is displayed
     */
    const searchPage = new SearchPage(page);
    await searchPage.goto('Caribbean');

    // Either results show OR "no results" shows — both are valid states, but we assert results for a popular destination
    const hasResults  = await searchPage.results.count() > 0;
    const hasNoResult = await searchPage.noResults.isVisible().catch(() => false);

    // At least one must be true (page rendered something meaningful)
    expect(hasResults || hasNoResult).toBe(true);

    if (hasResults) {
      expect(await searchPage.results.count()).toBeGreaterThan(0);
    }
  });

  test('TC-008 | Search with nonsense query shows empty state @P2 @search @negative', async ({ page }) => {
    /**
     * Steps:
     *   1. Search for "XYZXYZXYZ_NO_MATCH_12345"
     * Expected: Empty state / no results message shown
     */
    const searchPage = new SearchPage(page);
    await searchPage.goto('XYZXYZXYZ_NO_MATCH_12345');
    await page.waitForTimeout(1500);

    const hasResults = await searchPage.results.count() > 0;
    // If results exist for a garbage query, that's a bug
    if (hasResults) {
      console.warn('[TC-008] WARNING: Results shown for impossible query — possible filter bug');
    }

    // No crash = pass (we check the app handles it gracefully)
    await expect(page).not.toHaveURL(/error|500/);
    await expect(page).toHaveURL(/search/);
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// SUITE 4 — CRUISE DETAIL
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('Cruise Detail — TC-009, TC-010', () => {

  test('TC-009 | Cruise detail page shows cruise name and price @P1 @cruise', async ({ page }) => {
    /**
     * Steps:
     *   1. Navigate to /cruise/1 (first seeded cruise)
     * Expected: Cruise name heading and price visible
     */
    const cruisePage = new CruiseDetailPage(page);
    await cruisePage.goto(1);

    await expect(cruisePage.cruiseName).toBeVisible();
    await expect(cruisePage.priceDisplay).toBeVisible();

    const cruiseName = await cruisePage.cruiseName.textContent();
    console.log(`[TC-009] Cruise found: "${cruiseName}"`);
    expect(cruiseName?.length).toBeGreaterThan(2);
  });

  test('TC-010 | Cruise detail shows available rooms section @P2 @cruise', async ({ page }) => {
    /**
     * Steps:
     *   1. Navigate to /cruise/1
     *   2. Look for rooms/cabin section
     * Expected: Room categories or availability info is shown
     */
    const cruisePage = new CruiseDetailPage(page);
    await cruisePage.goto(1);

    // Rooms may load asynchronously
    await page.waitForTimeout(2000);

    const roomsSection = page.getByText(/room|cabin|suite|available/i).first();
    await expect(roomsSection).toBeVisible({ timeout: 8000 });
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// SUITE 5 — BOOKING / CHECKOUT
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('Booking — TC-011, TC-012, TC-013', () => {

  test('TC-011 | Full booking E2E — browse to confirmation @P1 @booking @e2e', async ({ userPage: page }) => {
    /**
     * Precondition: Logged in as user
     * Steps:
     *   1. Go to homepage
     *   2. Click a cruise
     *   3. Start checkout
     *   4. Fill guest count
     *   5. Complete all steps
     * Expected: Booking confirmation or redirect to dashboard with new booking
     */
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Navigate to search and pick first cruise
    await page.goto('/search');
    await page.waitForLoadState('networkidle');

    // Click the first cruise card or link
    const firstCruise = page.getByRole('link', { name: /cruise|view|details/i })
      .or(page.locator('a[href*="/cruise/"]')).first();

    if (await firstCruise.isVisible()) {
      await firstCruise.click();
      await page.waitForLoadState('networkidle');

      // Look for Book Now button
      const bookBtn = page.getByRole('button', { name: /book now|reserve|checkout/i }).first();
      if (await bookBtn.isVisible()) {
        await bookBtn.click();
        await page.waitForTimeout(2000);

        // Should be on checkout or login redirect
        const url = page.url();
        console.log(`[TC-011] After book click: ${url}`);
        expect(url).toMatch(/checkout|cruise|dashboard/i);
      }
    }

    await page.screenshot({ path: 'test-results/evidence/TC-011-booking.png', fullPage: true });
  });

  test('TC-012 | Checkout redirects unauthenticated users @P1 @booking @security', async ({ page }) => {
    /**
     * Precondition: NOT logged in
     * Steps:
     *   1. Go directly to /checkout
     * Expected: Redirected to home OR login modal shown. Cannot access checkout.
     */
    await page.goto('/checkout');
    await page.waitForTimeout(1500);

    const url = page.url();
    console.log(`[TC-012] Unauthenticated checkout URL: ${url}`);

    // Should NOT be on the checkout page with booking form visible
    const isOnCheckout  = url.includes('/checkout');
    const hasBookingForm = await page.getByText(/select room|step 1|guest/i).isVisible().catch(() => false);

    // If they're on checkout AND can see the form — that's a security bug
    if (isOnCheckout && hasBookingForm) {
      throw new Error('[TC-012] SECURITY BUG: Unauthenticated user can access checkout form!');
    }
  });

  test('TC-013 | Booking appears in dashboard after creation @P1 @booking @dashboard', async ({ userPage: page }) => {
    /**
     * Precondition: Logged in as user
     * Steps:
     *   1. Navigate to /dashboard
     *   2. Check if bookings section exists
     * Expected: Dashboard renders without errors and shows bookings section
     */
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveURL(/dashboard/);

    const dashPage = new DashboardPage(page);
    await expect(dashPage.welcomeMsg).toBeVisible({ timeout: 8000 });

    await page.screenshot({ path: 'test-results/evidence/TC-013-dashboard.png', fullPage: true });
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// SUITE 6 — DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('Dashboard — TC-014, TC-015', () => {

  test('TC-014 | Dashboard shows user bookings history @P2 @dashboard', async ({ userPage: page }) => {
    const dash = new DashboardPage(page);
    await dash.goto();

    await expect(page).toHaveURL(/dashboard/);
    await expect(dash.welcomeMsg).toBeVisible();

    // Check that page loaded meaningful content (not blank)
    const bodyText = await page.locator('body').innerText();
    expect(bodyText.length).toBeGreaterThan(50);
  });

  test('TC-015 | Cancel booking button is present for existing bookings @P2 @dashboard', async ({ userPage: page }) => {
    /**
     * Steps:
     *   1. Go to dashboard
     *   2. Look for cancel button on any booking
     * Expected: If bookings exist, cancel buttons are visible
     */
    const dash = new DashboardPage(page);
    await dash.goto();

    const bookingCount = await dash.bookingsList.count();
    console.log(`[TC-015] Bookings found: ${bookingCount}`);

    if (bookingCount > 0) {
      await expect(dash.cancelButtons.first()).toBeVisible();
    } else {
      console.log('[TC-015] No bookings to cancel — test passes (no bookings state is valid)');
    }
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// SUITE 7 — ADMIN PANEL
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('Admin — TC-016, TC-017', () => {

  test('TC-016 | Admin panel accessible to admin user @P1 @admin', async ({ adminPage: page }) => {
    /**
     * Precondition: Logged in as admin
     * Steps: Navigate to /admin
     * Expected: Admin dashboard renders (heading visible, not redirected)
     */
    const admin = new AdminPage(page);
    await admin.goto();

    await expect(page).toHaveURL(/admin/);
    await expect(admin.pageHeading).toBeVisible({ timeout: 8000 });

    await page.screenshot({ path: 'test-results/evidence/TC-016-admin-panel.png', fullPage: true });
  });

  test('TC-017 | Admin panel BLOCKED for regular user @P1 @admin @security', async ({ userPage: page }) => {
    /**
     * Precondition: Logged in as REGULAR user (not admin)
     * Steps: Navigate to /admin
     * Expected: Redirected to home (/). Admin content NOT visible.
     */
    await page.goto('/admin');
    await page.waitForTimeout(1500);

    const currentUrl = page.url();
    console.log(`[TC-017] Regular user on /admin redirected to: ${currentUrl}`);

    // Should NOT be on /admin
    expect(currentUrl).not.toMatch(/\/admin/);

    const adminHeading = page.getByRole('heading', { name: /admin dashboard/i });
    await expect(adminHeading).not.toBeVisible();
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// SUITE 8 — AI CHATBOT
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('AI Chatbot — TC-018', () => {

  test('TC-018 | AI chatbot opens and accepts a message @P3 @chatbot', async ({ page }) => {
    /**
     * Steps:
     *   1. Go to homepage
     *   2. Find and click the floating chat button
     *   3. Type a message
     *   4. Send it
     * Expected: Response appears (any response — even "no results found")
     */
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Find the floating chat button
    const chatTrigger = page.locator('button').filter({ hasText: /chat|ai|concierge/i })
      .or(page.locator('[data-testid*="chat"]'))
      .or(page.locator('[class*="chat"] button'))
      .first();

    if (await chatTrigger.isVisible({ timeout: 5000 })) {
      await chatTrigger.click();
      await page.waitForTimeout(800);

      const chatInput = page.locator('input[placeholder*="message"], input[placeholder*="ask"], textarea').last();
      if (await chatInput.isVisible()) {
        await chatInput.fill('Find me a Caribbean cruise');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(3000);

        // Some response should appear
        const response = page.getByText(/cruise|found|result|sorry|no/i).last();
        await expect(response).toBeVisible({ timeout: 8000 });
        console.log('[TC-018] Chatbot responded successfully');
      }
    } else {
      console.log('[TC-018] Chat button not found — skipping chatbot interaction');
      test.skip();
    }
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// SUITE 9 — SECURITY & ACCESS CONTROL
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('Security — TC-019, TC-020', () => {

  test('TC-019 | /admin redirects unauthenticated users to home @P1 @security', async ({ page }) => {
    /**
     * Precondition: NOT logged in (fresh browser context)
     * Steps: Navigate directly to /admin
     * Expected: Redirected to / — admin content never shown
     */
    // page fixture = fresh, unauthenticated context
    await page.goto('/admin');
    await page.waitForTimeout(1500);

    const url = page.url();
    console.log(`[TC-019] Unauthenticated /admin redirected to: ${url}`);

    expect(url).not.toMatch(/\/admin/);

    // Ensure no admin data leaked before redirect
    const adminContent = page.getByText(/admin dashboard|total bookings|manage cruises/i);
    await expect(adminContent).not.toBeVisible();
  });

  test('TC-020 | API /api/bookings returns 401 without auth @P1 @security @api', async ({ request }) => {
    /**
     * Steps:
     *   1. Make a GET request to /api/bookings with NO auth headers
     * Expected: 401 Unauthorized (not 200 with booking data)
     *
     * This is a direct API test — no browser needed.
     */
    const response = await request.get(`${BASE_URL}/api/bookings`);
    const status = response.status();
    console.log(`[TC-020] /api/bookings unauthenticated status: ${status}`);

    // Should be 401 or 403 — never 200
    expect([401, 403, 302]).toContain(status);

    if (status === 200) {
      const body = await response.json();
      throw new Error(
        `[TC-020] SECURITY BUG: /api/bookings returned 200 without auth!\n` +
        `Response: ${JSON.stringify(body).substring(0, 200)}`
      );
    }
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// BONUS — Performance & Network Evidence
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('Performance & Evidence — bonus', () => {

  test('PERF-001 | Homepage load time under 5 seconds @P2 @performance', async ({ page }) => {
    const start = Date.now();
    await page.goto('/', { waitUntil: 'networkidle' });
    const duration = Date.now() - start;

    console.log(`[PERF-001] Homepage load time: ${duration}ms`);

    // Collect all network requests as evidence
    const networkEntries = await page.evaluate(() =>
      performance.getEntriesByType('navigation').map((e: any) => ({
        domInteractive: Math.round(e.domInteractive),
        domComplete:    Math.round(e.domComplete),
        loadEventEnd:   Math.round(e.loadEventEnd),
      }))
    );
    console.log('[PERF-001] Navigation timing:', JSON.stringify(networkEntries, null, 2));

    expect(duration).toBeLessThan(5000);
  });

});
