import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { MonitorCheckStatus } from '../enums/monitor-check-status.enum.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorRunReport } from '../interfaces/i-monitor-run-report.js';
import type { ISlackRunLinks } from '../interfaces/i-slack-run-links.js';
import { SecretSentinelScanner } from '../test-support/secret-sentinel.spec-support.js';
import { FileRunReportStore } from './file.run-report-store.js';
import { HtmlRunReportService } from './html-run-report.service.js';

const directories: string[] = [];
const sentinels = new SecretSentinelScanner(1);
const [secret = ''] = sentinels.values;
const hostile = '<script>alert("x")</script>';

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/** The run's links, its redaction set holding the sentinel as `API_KEY`. */
const links: ISlackRunLinks = {
  viewRunUrl: null,
  editCheckBaseUrl: null,
  editCheckPaths: new Map(),
  reportPath: '.stainlex/monitor-report.html',
  runnerLabel: `runner ${hostile}`,
  environmentName: `staging ${secret}`,
  redactionSet: { secrets: [{ name: 'API_KEY', value: secret }] },
};

/** A report with one failed check whose every string is hostile or holds the sentinel. */
const report: IMonitorRunReport = {
  schemaVersion: 1,
  label: `nightly ${hostile}`,
  startedAt: '2026-12-11T10:00:00.000Z',
  finishedAt: '2026-12-11T10:00:01.000Z',
  isFailing: true,
  checks: [
    {
      name: `cards ${hostile}`,
      file: 'monitors/cards.monitor.yml',
      status: MonitorCheckStatus.failed,
      attempts: 2,
      maxAttempts: 2,
      durationMs: 120.4,
      steps: [
        {
          index: 1,
          label: `GET /cards?key=${secret}`,
          status: MonitorStepStatus.failed,
          failure: { kind: MonitorFailureKind.assertion, reason: `"quoted" & 'single' ${secret}` },
          request: { method: 'GET', url: `https://api.example.test/cards?key=${secret}` },
          response: {
            status: 500,
            timeMs: 42,
            sizeBytes: 30,
            excerpt: `<img src=x onerror=alert(1)> ${secret}`,
          },
          assertions: [
            {
              description: 'status equals 200',
              status: MonitorStepStatus.failed,
              expected: 'equals 200',
              actual: `500 <b>${secret}</b>`,
            },
          ],
          extracted: [],
          logLines: [`log ${hostile} ${secret}`],
          scriptsRun: 1,
          scriptsPassed: 0,
        },
      ],
      recovered: false,
      missedRuns: 0,
      overlapSkipped: 0,
    },
  ],
  notifications: [],
  diagnostics: [],
};

/** Renders the report, writes it through the file store into a new directory and returns the file's bytes. */
async function writeReport(): Promise<Buffer> {
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-html-report-'));
  directories.push(directory);
  const path = join(directory, 'nested', 'report.html');
  await new FileRunReportStore().write(path, new HtmlRunReportService().render(report, [], links));
  return readFileSync(path);
}

describe('HtmlRunReportService (F48, task 941)', () => {
  it('writes a self-contained HTML report with no script tag and every value escaped and redacted', async () => {
    const html = (await writeReport()).toString('utf8');
    expect(html.startsWith('<!DOCTYPE html>\n')).toBe(true);
    expect(html.endsWith('</body>\n</html>\n')).toBe(true);
    expect(html.toLowerCase()).not.toContain('<script');
    expect(html).not.toMatch(/<(?:img|link|iframe|object|embed)\b|<[^>]*\s(?:src|href)=/i);
    expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; {{env.API_KEY}}');
    expect(html).toContain('&quot;quoted&quot; &amp; &#39;single&#39; {{env.API_KEY}}');
    expect(html).toContain('<dt>Scripts passed</dt><dd>0 of 1</dd>');
    expect(html).toContain('<dt>Environment</dt><dd>staging {{env.API_KEY}}</dd>');
    expect(html).toContain('<tr><td>1</td><td>failed</td><td>42</td>');
    expect(html).not.toContain('\r');
    expect(sentinels.scanTexts([html])).toEqual([]);
  });

  it('shows a failed matchesSchema as its schema error in the HTML report', () => {
    const schemaReport: IMonitorRunReport = {
      ...report,
      checks: report.checks.map((check) => ({
        ...check,
        steps: check.steps.map((step) => ({
          ...step,
          assertions: [
            {
              description: 'matchesSchema',
              status: MonitorStepStatus.failed,
              expected: 'matchesSchema',
              actual: 'at /total: expected number, got "84.00"',
            },
          ],
        })),
      })),
    };
    const html = [...new HtmlRunReportService().render(schemaReport, [], links)].join('');
    expect(html).toContain(
      '<li><code>matchesSchema</code>: at /total: expected number, got &quot;84.00&quot;</li>',
    );
    expect(html).not.toContain('expected <code>matchesSchema</code>');
  });

  it('writes identical HTML bytes for the same run report', async () => {
    const first = await writeReport();
    const second = await writeReport();
    expect(first.equals(second)).toBe(true);
  });
});
