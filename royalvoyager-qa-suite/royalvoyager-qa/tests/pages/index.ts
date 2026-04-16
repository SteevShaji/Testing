/**
 * Page Object Models — RoyalVoyager
 *
 * Each page is its own class. Tests import the class and call methods.
 * If the UI changes (e.g. button text changes), only update this file.
 */

import { Page, Locator, expect } from '@playwright/test';

// ─── Base Page ─────────────────────────────────────────────────────────────────
export class BasePage {
  readonly page: Page;
  readonly navLoginBtn: Locator;
  readonly navLogo: Locator;
  readonly aiChatBtn: Locator;

  constructor(page: Page) {
    this.page = page;
    this.navLoginBtn  = page.getByRole('button', { name: /login|sign in/i });
    this.navLogo      = page.getByRole('link',   { name: /royal voyager/i });
    this.aiChatBtn    = page.locator('[data-testid="ai-chat-btn"], button').filter({ hasText: /chat|concierge|ai/i }).first();
  }

  async goto(path = '/') {
    await this.page.goto(path);
  }

  async getPageTitle() {
    return this.page.title();
  }

  async getConsoleErrors(): Promise<string[]> {
    const errors: string[] = [];
    this.page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    return errors;
  }
}

// ─── Home Page ─────────────────────────────────────────────────────────────────
export class HomePage extends BasePage {
  readonly heroHeading:   Locator;
  readonly searchInput:   Locator;
  readonly searchButton:  Locator;
  readonly cruiseCards:   Locator;

  constructor(page: Page) {
    super(page);
    this.heroHeading  = page.getByRole('heading').first();
    this.searchInput  = page.getByPlaceholder(/destination|search|where/i);
    this.searchButton = page.getByRole('button', { name: /search|find/i }).first();
    this.cruiseCards  = page.locator('[data-testid="cruise-card"], .cruise-card, article').filter({ hasText: /cruise|night|day/i });
  }

  async search(query: string) {
    await this.searchInput.fill(query);
    await this.searchButton.click();
    await this.page.waitForURL(/search/);
  }
}

// ─── Login Modal ──────────────────────────────────────────────────────────────
export class LoginModal extends BasePage {
  readonly emailInput:    Locator;
  readonly passwordInput: Locator;
  readonly submitBtn:     Locator;
  readonly errorMsg:      Locator;
  readonly modal:         Locator;

  constructor(page: Page) {
    super(page);
    this.modal         = page.locator('[role="dialog"], .modal, [data-testid="login-modal"]').first();
    this.emailInput    = page.getByLabel(/email/i).or(page.locator('input[type="email"], input[name="email"]')).first();
    this.passwordInput = page.getByLabel(/password/i).or(page.locator('input[type="password"]')).first();
    this.submitBtn     = page.getByRole('button', { name: /sign in|login|submit/i }).last();
    this.errorMsg      = page.getByText(/invalid|incorrect|wrong|error/i).or(page.locator('[data-testid="error-msg"]')).first();
  }

  async open() {
    await this.navLoginBtn.click();
    await this.modal.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  }

  async login(email: string, password: string) {
    await this.open();
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitBtn.click();
  }

  async loginAs(role: 'admin' | 'user') {
    const creds = {
      admin: { email: 'admin@royalvoyager.com', password: 'admin123' },
      user:  { email: 'user@royalvoyager.com',  password: 'user123'  },
    };
    await this.login(creds[role].email, creds[role].password);
    await this.page.waitForTimeout(1500);
  }
}

// ─── Search Results Page ───────────────────────────────────────────────────────
export class SearchPage extends BasePage {
  readonly results:     Locator;
  readonly noResults:   Locator;
  readonly resultCount: Locator;

  constructor(page: Page) {
    super(page);
    this.results     = page.locator('[data-testid="cruise-card"], .cruise-card, article').filter({ hasText: /night|day|from/i });
    this.noResults   = page.getByText(/no cruises|no results|not found/i);
    this.resultCount = page.getByText(/\d+ cruise/i);
  }

  async goto(query?: string) {
    const url = query ? `/search?dest=${encodeURIComponent(query)}` : '/search';
    await this.page.goto(url);
    await this.page.waitForLoadState('networkidle');
  }
}

// ─── Cruise Detail Page ────────────────────────────────────────────────────────
export class CruiseDetailPage extends BasePage {
  readonly cruiseName:   Locator;
  readonly bookButton:   Locator;
  readonly roomsList:    Locator;
  readonly priceDisplay: Locator;

  constructor(page: Page) {
    super(page);
    this.cruiseName   = page.getByRole('heading', { level: 1 }).or(page.locator('h1')).first();
    this.bookButton   = page.getByRole('button', { name: /book now|reserve|checkout/i }).first();
    this.roomsList    = page.locator('[data-testid="room"], .room-card, [class*="room"]').first();
    this.priceDisplay = page.getByText(/\$[\d,]+/i).first();
  }

  async goto(id: string | number) {
    await this.page.goto(`/cruise/${id}`);
    await this.page.waitForLoadState('networkidle');
  }
}

// ─── Dashboard Page ────────────────────────────────────────────────────────────
export class DashboardPage extends BasePage {
  readonly welcomeMsg:    Locator;
  readonly bookingsList:  Locator;
  readonly cancelButtons: Locator;
  readonly noBookings:    Locator;

  constructor(page: Page) {
    super(page);
    this.welcomeMsg    = page.getByText(/welcome|dashboard|my bookings/i).first();
    this.bookingsList  = page.locator('[data-testid="booking"], .booking-card, [class*="booking"]');
    this.cancelButtons = page.getByRole('button', { name: /cancel/i });
    this.noBookings    = page.getByText(/no bookings|no reservations|nothing here/i);
  }

  async goto() {
    await this.page.goto('/dashboard');
    await this.page.waitForLoadState('networkidle');
  }
}

// ─── Admin Page ────────────────────────────────────────────────────────────────
export class AdminPage extends BasePage {
  readonly pageHeading: Locator;
  readonly statsCards:  Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = page.getByRole('heading', { name: /admin/i }).first();
    this.statsCards  = page.locator('[data-testid="stat"], [class*="stat"], [class*="metric"]');
  }

  async goto() {
    await this.page.goto('/admin');
    await this.page.waitForLoadState('networkidle');
  }
}
