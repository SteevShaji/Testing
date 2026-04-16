/**
 * JIRA Auto-Bug Reporter
 *
 * This Playwright reporter runs after every test.
 * On FAILURE: captures all artifacts and creates a JIRA Bug automatically.
 *
 * Required .env variables:
 *   JIRA_URL=https://yourcompany.atlassian.net
 *   JIRA_TOKEN=your-api-token-here         (Settings → Security → API tokens)
 *   JIRA_EMAIL=you@company.com
 *   JIRA_PROJECT_KEY=RV                    (your project key e.g. "RV")
 *   JIRA_ASSIGNEE_ACCOUNT_ID=abc123        (optional: auto-assign to dev)
 */

import {
  Reporter, TestCase, TestResult, FullConfig,
  TestStep, FullResult
} from '@playwright/test/reporter';
import fs from 'fs';
import path from 'path';

interface ArtifactPaths {
  screenshot?: string;
  video?:      string;
  trace?:      string;
}

export default class JiraReporter implements Reporter {
  private results: Array<{ test: TestCase; result: TestResult }> = [];
  private config!: FullConfig;

  onBegin(config: FullConfig) {
    this.config = config;
    console.log('\n🔷 JIRA Reporter active — failed tests will auto-create JIRA bugs\n');
  }

  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status === 'failed' || result.status === 'timedOut') {
      this.results.push({ test, result });
    }
  }

  async onEnd(result: FullResult) {
    const failed = this.results;
    if (failed.length === 0) {
      console.log('✅ All tests passed — no JIRA bugs created\n');
      return;
    }

    console.log(`\n🐛 ${failed.length} test(s) failed — creating JIRA bugs...\n`);

    for (const { test, result } of failed) {
      try {
        await this.createJiraBug(test, result);
      } catch (err: any) {
        console.error(`❌ JIRA bug creation failed for "${test.title}": ${err.message}`);
      }
    }

    // Write a summary report
    this.writeSummaryReport(failed);
  }

  // ─── Core: Create JIRA Bug ──────────────────────────────────────────────────
  private async createJiraBug(test: TestCase, result: TestResult) {
    const {
      JIRA_URL, JIRA_TOKEN, JIRA_EMAIL,
      JIRA_PROJECT_KEY = 'RV', JIRA_ASSIGNEE_ACCOUNT_ID
    } = process.env;

    if (!JIRA_URL || !JIRA_TOKEN || !JIRA_EMAIL) {
      console.log(`⚠️  JIRA env vars missing — skipping bug creation for: ${test.title}`);
      console.log('    Set JIRA_URL, JIRA_TOKEN, JIRA_EMAIL in your .env\n');
      return;
    }

    const testId      = this.extractTestId(test.title);
    const priority    = this.extractPriority(test.title);
    const duration    = (result.duration / 1000).toFixed(1);
    const errorMsg    = result.error?.message || 'Unknown error';
    const stackTrace  = result.error?.stack   || 'No stack trace';
    const artifacts   = this.collectArtifacts(result);
    const consoleLog  = this.formatConsoleMessages(result);
    const sessionInfo = this.buildSessionInfo(test, result);
    const steps       = this.formatTestSteps(result.steps);
    const timestamp   = new Date().toISOString();

    // ── Build JIRA issue description (Atlassian Document Format / wiki markup) ──
    const description = {
      version: 1,
      type: 'doc',
      content: [
        this.adfHeading('Test Failure — Automated Report', 2),
        this.adfPanel('error', [
          this.adfParagraph(`*Test ID:* ${testId || test.title}`),
          this.adfParagraph(`*Duration:* ${duration}s`),
          this.adfParagraph(`*Timestamp:* ${timestamp}`),
          this.adfParagraph(`*Status:* ${result.status.toUpperCase()}`),
        ]),
        this.adfHeading('Error Message', 3),
        this.adfCodeBlock(errorMsg, 'text'),
        this.adfHeading('Stack Trace', 3),
        this.adfCodeBlock(stackTrace.substring(0, 3000), 'text'),
        this.adfHeading('Steps Executed', 3),
        this.adfCodeBlock(steps, 'text'),
        this.adfHeading('Console & Browser Logs', 3),
        this.adfCodeBlock(consoleLog || 'No console errors captured', 'text'),
        this.adfHeading('Session & Environment Info', 3),
        this.adfCodeBlock(sessionInfo, 'json'),
        this.adfHeading('Artifacts Attached', 3),
        this.adfParagraph(
          Object.entries(artifacts)
            .map(([k, v]) => `• ${k}: ${v ? '✓ Attached' : '✗ Not captured'}`)
            .join('\n')
        ),
        this.adfHeading('Reproduction Steps', 3),
        this.adfParagraph(
          '1. Run: npx playwright test --grep "' + test.title + '"\n' +
          '2. Or open trace: npx playwright show-trace <trace.zip>\n' +
          '3. Environment: see Session Info above'
        ),
      ],
    };

    // ── Create JIRA Bug via REST API ──────────────────────────────────────────
    const jiraPriority = { P1: 'Blocker', P2: 'Major', P3: 'Minor' }[priority] || 'Major';
    const authHeader = Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`).toString('base64');

    const issueBody: Record<string, any> = {
      fields: {
        project:     { key: JIRA_PROJECT_KEY },
        issuetype:   { name: 'Bug' },
        summary:     `[AUTO-BUG] ${testId ? testId + ' | ' : ''}${test.title} — FAILED`,
        description,
        priority:    { name: jiraPriority },
        labels:      ['playwright-auto', 'regression', 'automated-test', priority.toLowerCase()],
      },
    };

    if (JIRA_ASSIGNEE_ACCOUNT_ID) {
      issueBody.fields.assignee = { accountId: JIRA_ASSIGNEE_ACCOUNT_ID };
    }

    const createRes = await fetch(`${JIRA_URL}/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${authHeader}`,
        'Content-Type':  'application/json',
        'Accept':        'application/json',
      },
      body: JSON.stringify(issueBody),
    });

    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`JIRA API ${createRes.status}: ${errText.substring(0, 500)}`);
    }

    const issue = await createRes.json() as { key: string; id: string };
    console.log(`  ✅ Bug created: ${JIRA_URL}/browse/${issue.key} — "${test.title}"`);

    // ── Upload attachments ────────────────────────────────────────────────────
    await this.uploadAttachments(issue.key, artifacts, authHeader, JIRA_URL);

    // ── Write bug link to local log ───────────────────────────────────────────
    const logPath = 'test-results/jira-bugs.log';
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.appendFileSync(logPath, `${timestamp} | ${issue.key} | ${test.title}\n`);

    return issue.key;
  }

  // ─── Upload files to JIRA issue ─────────────────────────────────────────────
  private async uploadAttachments(
    issueKey: string,
    artifacts: ArtifactPaths,
    authHeader: string,
    jiraUrl: string
  ) {
    for (const [type, filePath] of Object.entries(artifacts)) {
      if (!filePath || !fs.existsSync(filePath)) continue;

      try {
        const formData = new FormData();
        const fileBuffer = fs.readFileSync(filePath);
        const blob = new Blob([fileBuffer]);
        formData.append('file', blob, path.basename(filePath));

        const res = await fetch(`${jiraUrl}/rest/api/3/issue/${issueKey}/attachments`, {
          method: 'POST',
          headers: {
            'Authorization':   `Basic ${authHeader}`,
            'X-Atlassian-Token': 'no-check',
          },
          body: formData,
        });

        if (res.ok) {
          console.log(`    📎 Attached ${type}: ${path.basename(filePath)}`);
        } else {
          console.warn(`    ⚠️  Could not attach ${type}: ${res.status}`);
        }
      } catch (e: any) {
        console.warn(`    ⚠️  Attachment error for ${type}: ${e.message}`);
      }
    }
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  private collectArtifacts(result: TestResult): ArtifactPaths {
    const artifacts: ArtifactPaths = {};
    for (const attachment of result.attachments) {
      if (!attachment.path) continue;
      if (attachment.name === 'screenshot') artifacts.screenshot = attachment.path;
      if (attachment.name === 'video')      artifacts.video      = attachment.path;
      if (attachment.name === 'trace')      artifacts.trace      = attachment.path;
    }
    return artifacts;
  }

  private formatConsoleMessages(result: TestResult): string {
    return result.attachments
      .filter(a => a.name === 'stderr' || a.name === 'stdout')
      .map(a => a.body?.toString() || '')
      .join('\n')
      .substring(0, 2000);
  }

  private buildSessionInfo(test: TestCase, result: TestResult): string {
    return JSON.stringify({
      testId:          this.extractTestId(test.title),
      testTitle:       test.title,
      file:            test.location.file,
      line:            test.location.line,
      duration_ms:     result.duration,
      status:          result.status,
      retries:         result.retry,
      workerIndex:     result.workerIndex,
      baseURL:         process.env.BASE_URL || 'http://localhost:3000',
      browser:         'chromium',
      viewport:        '1280x720',
      timestamp:       new Date().toISOString(),
      nodeVersion:     process.version,
      platform:        process.platform,
      env:             process.env.NODE_ENV || 'test',
    }, null, 2);
  }

  private formatTestSteps(steps: TestStep[]): string {
    if (!steps?.length) return 'No steps captured';
    return steps
      .map((s, i) => `${i + 1}. [${s.duration}ms] ${s.title}`)
      .join('\n');
  }

  private extractTestId(title: string): string {
    const match = title.match(/TC-\d+|PERF-\d+/i);
    return match ? match[0] : '';
  }

  private extractPriority(title: string): string {
    const match = title.match(/@(P[123])/i);
    return match ? match[1].toUpperCase() : 'P2';
  }

  private writeSummaryReport(failed: Array<{ test: TestCase; result: TestResult }>) {
    const reportPath = 'test-results/failure-summary.json';
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    const summary = failed.map(({ test, result }) => ({
      id:       this.extractTestId(test.title),
      title:    test.title,
      status:   result.status,
      error:    result.error?.message?.substring(0, 500),
      duration: result.duration,
    }));
    fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2));
    console.log(`\n📄 Failure summary: ${reportPath}\n`);
  }

  // ─── Atlassian Document Format builders ─────────────────────────────────────
  private adfHeading(text: string, level: number) {
    return { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] };
  }

  private adfParagraph(text: string) {
    return { type: 'paragraph', content: [{ type: 'text', text }] };
  }

  private adfCodeBlock(code: string, language: string) {
    return { type: 'codeBlock', attrs: { language }, content: [{ type: 'text', text: code }] };
  }

  private adfPanel(panelType: string, content: any[]) {
    return { type: 'panel', attrs: { panelType }, content };
  }
}
