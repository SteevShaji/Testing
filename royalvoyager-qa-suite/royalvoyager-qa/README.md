# RoyalVoyager QA Automation Suite

Full Playwright automation for the RoyalVoyager cruise booking platform.
20 test cases · Screenshots · Videos · Traces · Network HAR · Auto JIRA Bug creation

---

## Quick Start (5 minutes)

```bash
# 1. Install dependencies
npm install

# 2. Install Playwright browsers
npm run install:browsers

# 3. Copy and fill in environment variables
cp .env.example .env
# → Edit .env and set BASE_URL, test credentials

# 4. Make sure the app is running
cd ../    # (your Next.js app folder)
npm run dev

# 5. Seed the database with test data
npx prisma db seed

# 6. Run all tests
npm test
```

---

## Project Structure

```
royalvoyager-qa/
├── playwright.config.ts          # Config: video, screenshots, trace, HAR, reporter
├── .env.example                  # Copy to .env and fill in secrets
├── package.json
│
├── tests/
│   ├── royalvoyager.spec.ts      # All 20 test cases
│   ├── pages/
│   │   └── index.ts              # Page Object Models (POM)
│   ├── fixtures/
│   │   └── auth.ts               # Authenticated browser fixtures
│   └── reporters/
│       └── jira-reporter.ts      # Auto-creates JIRA bugs on failure
│
├── test-results/                 # Generated on each run
│   ├── evidence/                 # Manual screenshots
│   ├── network-logs/             # HAR files (all API calls)
│   ├── failure-summary.json      # Quick summary of failures
│   └── jira-bugs.log             # List of auto-created JIRA issues
│
├── reports/
│   ├── html-report/              # Full visual HTML report
│   └── results.json              # Raw JSON results
│
└── .auth/                        # Saved session state (gitignored)
    ├── admin.json
    └── user.json
```

---

## Running Tests

```bash
# All 20 tests
npm test

# Only critical (P1) tests
npm run test:p1

# Only smoke tests (fastest, run first in CI)
npm run test:smoke

# Only auth tests
npm run test:auth

# Only security tests
npm run test:security

# Run a specific test by ID
npx playwright test --grep "TC-003"

# Run with browser visible (good for debugging)
npm run test:headed

# Interactive UI mode (best for development)
npm run test:ui

# Debug mode (step through each action)
npm run test:debug
```

---

## Evidence Captured on Every Failure

| Artifact | File | What it shows |
|---|---|---|
| **Screenshot** | `test-results/*.png` | Pixel-perfect browser state at failure moment |
| **Video** | `test-results/*.webm` | Full recording from test start to failure |
| **Trace** | `test-results/*.zip` | Timeline, DOM snapshots, network, console — open at trace.playwright.dev |
| **Network HAR** | `test-results/network-logs/*.har` | Every API call: URL, status, request, response, timing |
| **Console Errors** | In HTML report | JavaScript errors from browser console |
| **Session Info** | In JIRA bug | Browser, OS, viewport, URL, test ID, timestamp, Node version |

---

## Viewing Reports

```bash
# HTML report (most visual — shows pass/fail, screenshots, videos)
npm run report

# JSON results (for CI parsing)
cat reports/results.json

# Open a Playwright trace (most detailed — click through each action)
npx playwright show-trace test-results/<trace.zip>

# Open HAR network log (in Chrome DevTools or har.tech)
# → Chrome DevTools → Network tab → Import HAR
```

---

## JIRA Integration Setup

1. **Get a JIRA API token**:
   - Go to [https://id.atlassian.com/manage-profile/security/api-tokens](https://id.atlassian.com/manage-profile/security/api-tokens)
   - Click "Create API token"
   - Copy the token

2. **Fill in .env**:
   ```
   JIRA_URL=https://yourcompany.atlassian.net
   JIRA_EMAIL=your-email@company.com
   JIRA_TOKEN=<paste your token here>
   JIRA_PROJECT_KEY=RV
   ```

3. **Run tests** — any failure automatically creates a JIRA Bug with:
   - Full error message + stack trace
   - Screenshot attached
   - Video attached
   - Console log attached
   - Network HAR attached
   - Session/environment info
   - Steps to reproduce
   - Priority mapped from test tag (@P1 → Blocker, @P2 → Major, @P3 → Minor)

4. **Check created bugs**:
   ```bash
   cat test-results/jira-bugs.log
   ```

---

## Test Case Reference

| TC ID | Title | Category | Priority |
|---|---|---|---|
| TC-001 | Homepage loads and title is correct | Smoke | P1 |
| TC-002 | Navigation links visible and clickable | Smoke | P1 |
| TC-003 | Login with valid admin credentials | Auth | P1 |
| TC-004 | Login with invalid password shows error | Auth | P1 |
| TC-005 | Login with empty fields shows validation | Auth | P2 |
| TC-006 | Logout clears session | Auth | P1 |
| TC-007 | Search returns results for valid destination | Search | P1 |
| TC-008 | Search with nonsense query shows empty state | Search | P2 |
| TC-009 | Cruise detail page shows name and price | Cruise | P1 |
| TC-010 | Cruise detail shows rooms section | Cruise | P2 |
| TC-011 | Full booking E2E — browse to confirmation | Booking | P1 |
| TC-012 | Checkout blocks unauthenticated users | Security | P1 |
| TC-013 | Booking appears in dashboard | Booking | P1 |
| TC-014 | Dashboard shows booking history | Dashboard | P2 |
| TC-015 | Cancel booking button present | Dashboard | P2 |
| TC-016 | Admin panel accessible to admin | Admin | P1 |
| TC-017 | Admin panel blocked for regular user | Security | P1 |
| TC-018 | AI chatbot opens and responds | Chatbot | P3 |
| TC-019 | /admin redirects unauthenticated users | Security | P1 |
| TC-020 | /api/bookings returns 401 without auth | API/Security | P1 |
| PERF-001 | Homepage load time under 5 seconds | Performance | P2 |

---

## Adding New Test Cases

```typescript
// In royalvoyager.spec.ts — add a new test:
test('TC-021 | My new test @P2 @featureName', async ({ page }) => {
  /**
   * Precondition: ...
   * Steps: ...
   * Expected: ...
   */
  await page.goto('/some-page');
  await expect(page.getByText('Expected content')).toBeVisible();
});
```

Tags to use: `@P1` `@P2` `@P3` `@smoke` `@auth` `@booking` `@security` `@api`

---

## CI/CD (GitHub Actions)

```yaml
# .github/workflows/qa.yml
name: QA Automation
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
        working-directory: royalvoyager-qa
      - run: npx playwright install chromium --with-deps
        working-directory: royalvoyager-qa
      - run: npm test
        working-directory: royalvoyager-qa
        env:
          CI: true
          BASE_URL: http://localhost:3000
          JIRA_URL: ${{ secrets.JIRA_URL }}
          JIRA_EMAIL: ${{ secrets.JIRA_EMAIL }}
          JIRA_TOKEN: ${{ secrets.JIRA_TOKEN }}
          JIRA_PROJECT_KEY: RV
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report
          path: royalvoyager-qa/reports/
```
