import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createConformanceModule,
  ScriptedAction,
  type IScriptedServerHandle,
} from '../../packages/conformance/src/index.js';
import {
  readExpectedImportFile,
  SecretSentinelScanner,
} from '../../packages/monitor/src/test-support/monitor.spec-support.js';
import { repositoryRoot, runCli, testTimeoutMs } from './e2e-support.js';

/**
 * F48 acceptance 1, import fidelity (M15 task 980): each representative Runscope fixture imports with at least
 * 90% of steps unchanged, and every exception is named in the report. The split into representative buckets
 * (90% bar) and a coverage bucket (every item reported, no bar) is design U-4(a). Grading is design §18 U-5(a).
 */

/** One test's fidelity in the JSON outcome. */
interface IFidelityRow {
  test: string;
  steps: number;
  unchanged: number;
  withChanges: number;
  manual: number;
}

/** The part of the JSON outcome this spec reads. */
interface IImportOutcome {
  reportText: string;
  writtenPaths: string[];
  fidelity: IFidelityRow[];
}

const fixturesRoot = join(repositoryRoot, 'test/fixtures/runscope');
const unchangedBar = 0.9;
const representativeBuckets = [
  { bucket: 'checkout-bucket', steps: 30 },
  { bucket: 'auth-chain-bucket', steps: 11 },
  { bucket: 'scripted-bucket', steps: 6 },
];
const scanner = new SecretSentinelScanner(50);
const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-f48-acceptance-'));

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

/** @returns the export files of a bucket, as a user passes them. */
function listExportFiles(bucket: string): string[] {
  const directory = join(fixturesRoot, bucket);
  const schedulesPath = join(directory, 'schedules.json');
  return [
    join(directory, 'tests.json'),
    ...readdirSync(join(directory, 'environments'))
      .sort()
      .map((file) => join(directory, 'environments', file)),
    ...(existsSync(schedulesPath) ? [schedulesPath] : []),
  ];
}

/** @returns every file under a directory, as absolute paths. */
function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(directory, entry.name)) : [join(directory, entry.name)],
  );
}

/** Imports one bucket with the built CLI. */
async function importBucket(
  bucket: string,
): Promise<{ run: Awaited<ReturnType<typeof runCli>>; outcome: IImportOutcome; out: string }> {
  const out = join(scratchDirectory, bucket);
  const run = await runCli(repositoryRoot, [
    '--format',
    'json',
    'monitor',
    'import',
    'runscope',
    ...listExportFiles(bucket),
    '--out',
    out,
  ]);
  return { run, outcome: JSON.parse(run.stdout) as IImportOutcome, out };
}

/** @returns the item lines and table rows of a report, which carry no date or file list. */
function listReportEntries(report: string): string[] {
  return report.split('\n').filter((line) => line.startsWith('- ') || line.startsWith('| '));
}

/** @returns the "Converted with changes" and "Needs attention" sections of a report, headings included. */
function listExceptionSections(report: string): string {
  return report
    .split(/^(?=## )/m)
    .filter((section) => /^## (Converted with changes|Needs attention)\n/.test(section))
    .join('');
}

/** Fails when a sentinel secret, planted by the fixture or by the scanner, reached a file or the output. */
async function expectNoSecretLeak(bucket: string, out: string, stdout: string): Promise<void> {
  const planted = JSON.parse(
    readFileSync(join(fixturesRoot, bucket, 'sentinels.json'), 'utf8'),
  ) as string[];
  const files = listFiles(out);
  const texts = [stdout, ...files.map((file) => readFileSync(file, 'utf8'))];
  expect(planted.length).toBeGreaterThan(0);
  expect(files.length).toBeGreaterThan(0);
  expect(await scanner.scanFiles(files)).toEqual([]);
  expect(scanner.scanTexts(texts)).toEqual([]);
  expect(texts.flatMap((text) => planted.filter((secret) => text.includes(secret)))).toEqual([]);
}

describe('f48-acceptance-1', () => {
  for (const { bucket, steps } of representativeBuckets) {
    it(
      `imports the ${bucket.replace('-bucket', '')} bucket with at least 90% of steps unchanged`,
      async () => {
        const { run, outcome, out } = await importBucket(bucket);
        const total = outcome.fidelity.reduce((sum, row) => sum + row.steps, 0);
        const unchanged = outcome.fidelity.reduce((sum, row) => sum + row.unchanged, 0);

        expect(run.exitCode).toBe(0);
        expect(total).toBe(steps);
        expect(unchanged / total).toBeGreaterThanOrEqual(unchangedBar);
        const written = readFileSync(join(out, 'runscope-import-report.md'), 'utf8');
        const exceptions = listExceptionSections(written);
        expect(written).toBe(outcome.reportText);
        expect(exceptions).toContain('## Converted with changes');
        expect(exceptions).toContain('## Needs attention');
        for (const row of outcome.fidelity) {
          expect(row.unchanged + row.withChanges + row.manual).toBe(row.steps);
          if (row.withChanges + row.manual > 0) {
            expect(exceptions).toContain(`\`${row.test}\` step`);
          }
        }
        await expectNoSecretLeak(bucket, out, run.stdout);
      },
      testTimeoutMs,
    );
  }

  it(
    'reports every item of the coverage bucket, with no unchanged bar',
    async () => {
      const bucket = 'coverage-bucket';
      const { run, outcome, out } = await importBucket(bucket);
      const written = readFileSync(join(out, 'runscope-import-report.md'), 'utf8');
      const expected = readExpectedImportFile(
        join(fixturesRoot, bucket, 'expected', 'runscope-import-report.md'),
      );
      const reported = new Set(listReportEntries(written));
      const unreported = listReportEntries(expected).filter((entry) => !reported.has(entry));

      expect(run.exitCode).toBe(0);
      expect(written).toBe(outcome.reportText);
      expect(listReportEntries(expected).length).toBeGreaterThan(0);
      expect(unreported).toEqual([]);
      expect(outcome.fidelity.reduce((sum, row) => sum + row.steps, 0)).toBe(22);
      await expectNoSecretLeak(bucket, out, run.stdout);
    },
    testTimeoutMs,
  );
});

/** The environment variable that holds the Slack webhook URL, as the check file's `slack.webhook` names it. */
const webhookVariable = 'F48_SLACK_WEBHOOK';
/** The environment variable that holds the API token the check sends; its value is a planted sentinel. */
const tokenVariable = 'F48_API_TOKEN';
const [apiToken = ''] = scanner.values;

/** One field of a Slack card. */
interface ISlackField {
  title: string;
  value: string;
}

/** One Slack attachment, the part of a legacy card this spec reads. */
interface ISlackCard {
  color: string;
  title: string;
  text?: string;
  fields: ISlackField[];
}

/** One recorded Slack webhook body. */
interface ISlackBody {
  text: string;
  attachments: ISlackCard[];
}

/** @returns the value of a card's field. */
function readField(card: ISlackCard | undefined, title: string): string | undefined {
  return card?.fields.find((field) => field.title === title)?.value;
}

describe('f48-acceptance-4', () => {
  const { scriptedServer } = createConformanceModule(
    createSourcePositionsModule().yamlSourceService,
    { run: () => Promise.reject(new Error('this spec runs no driver')) },
  );
  const checkDirectory = join(scratchDirectory, 'acceptance-4');
  const statePath = join(checkDirectory, 'state.json');
  let api: IScriptedServerHandle;
  let slack: IScriptedServerHandle;

  beforeAll(async () => {
    const passingBody = { status: 'ok' };
    const failingBody = { status: 'degraded', token: apiToken };
    api = await scriptedServer.start([
      {
        method: 'GET',
        path: '/health',
        responses: [
          { action: ScriptedAction.respond, status: 200, body: passingBody },
          { action: ScriptedAction.respond, status: 200, body: failingBody },
          { action: ScriptedAction.respond, status: 200, body: passingBody },
        ],
      },
    ]);
    slack = await scriptedServer.start([
      {
        method: 'POST',
        path: '/hook',
        responses: Array.from({ length: 3 }, () => ({
          action: ScriptedAction.respond,
          status: 200,
          body: 'ok',
        })),
      },
    ]);
    mkdirSync(checkDirectory, { recursive: true });
    writeFileSync(
      join(checkDirectory, 'health.monitor.yml'),
      [
        'name: health',
        'notify: every-run',
        'retries: 0',
        'slack:',
        `  webhook: '{{env.${webhookVariable}}}'`,
        'steps:',
        '  - request:',
        '      method: GET',
        `      url: ${api.origin}/health`,
        '      headers:',
        `        authorization: 'Bearer {{env.${tokenVariable}}}'`,
        '    assert:',
        '      - { source: status, is: equals, value: 200 }',
        '      - { source: json, path: "$.status", is: equals, value: ok }',
        '',
      ].join('\n'),
    );
  });

  afterAll(async () => {
    await Promise.all([api.stop(), slack.stop()]);
  });

  it(
    'posts one message per run: a failure names its evidence and the next pass reports the recovery',
    async () => {
      const runs = [];
      for (let run = 0; run < 3; run += 1) {
        runs.push(
          await runCli(
            scratchDirectory,
            ['monitor', 'run', '--dir', checkDirectory, '--state', statePath],
            undefined,
            {
              [webhookVariable]: `${slack.origin}/hook`,
              [tokenVariable]: apiToken,
            },
          ),
        );
      }
      const posts = slack.listRecordedRequests();
      const bodies = posts.map((post) => JSON.parse(post.body) as ISlackBody);

      expect(runs.map((run) => run.exitCode)).toEqual([0, 1, 0]);
      expect(posts).toHaveLength(3);
      expect(bodies.map((body) => body.attachments.length)).toEqual([1, 1, 1]);
      const [passed, failed, recovered] = bodies.map((body) => body.attachments[0]);
      expect(readField(passed, 'Status')).toBe('Passed');
      expect(passed?.text).toBeUndefined();

      expect(failed?.color).toBe('#D93F0B');
      expect(readField(failed, 'Status')).toBe('Failed');
      const [stepLine, assertionLine, responseLine, ...excerptBlock] = (failed?.text ?? '').split(
        '\n',
      );
      expect(stepLine).toBe(
        `*health* failed at step 1 of 1: GET ${api.origin}/health (attempt 1 of 1)`,
      );
      expect(assertionLine).toBe(
        '• `json $.status equals "ok"`: expected `equals "ok"`, got `"degraded"`',
      );
      expect(responseLine).toMatch(/^• Response: 200 in \d+(\.\d+)? ms$/);
      expect(excerptBlock).toEqual([
        '```',
        `{"status":"degraded","token":"{{env.${tokenVariable}}}"}`,
        '```',
      ]);

      expect(recovered?.color).toBe('#2EB67D');
      expect(readField(recovered, 'Status')).toMatch(/^Recovered \(after \d+ failed runs\)$/);
      expect(recovered?.text).toBeUndefined();

      expect(
        scanner.scanTexts([...posts.map((post) => post.body), ...runs.map((run) => run.stdout)]),
      ).toEqual([]);
      expect(await scanner.scanFiles([statePath])).toEqual([]);
    },
    testTimeoutMs,
  );
});
