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

import { createStainlexCore } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  NodeHttpRequester,
  type IMonitorDaemonRequest,
  type IMonitorRunReport,
} from '../../packages/monitor/src/index.js';
import {
  createScriptedServer,
  FakeClock,
  FakeTimer,
  LoopbackOnlyHttpRequester,
  ScriptedAction,
  SecretSentinelScanner,
  type IScriptedServerHandle,
} from '../../packages/monitor/src/test-support/monitor.spec-support.js';
import { repositoryRoot, runCli, testTimeoutMs } from './e2e-support.js';

/**
 * F48 acceptance 7, no secret in any output (M15 task 987): no secret value appears in any file the importer or
 * `generate` produces, and none reaches the state, a report (pretty, json, junit, the HTML file), stdout, stderr,
 * the daemon's saved reports or a Slack body. Every secret shape is planted (design §12, appendix §I).
 */

/** The names of the environment variables the run scenarios plant secrets in. */
const secretVariables = {
  environmentKey: 'ACC7_ENV_KEY',
  environmentBearer: 'ACC7_ENV_BEARER',
  stepJwt: 'ACC7_STEP_JWT',
  stepBasic: 'ACC7_STEP_BASIC',
  bodyPem: 'ACC7_BODY_PEM',
  scriptKey: 'ACC7_SCRIPT_KEY',
  slackHook: 'ACC7_SLACK_HOOK',
};

const scanner = new SecretSentinelScanner(50);
const slackPathSecret = 'SENTINEL_SLACK_ACC7';
const pemBodyLine = 'SENTINELPEMBODYACC7';
const bearerToken = 'SENTINEL_BEARER_ACC7_TOKEN';
const basicPassword = 'SENTINEL_BASIC_ACC7_PASSWORD';
const jwtSignature = 'SENTINEL_SIG_ACC7';
const environmentKey = 'sk_live_SENTINEL_1';
const scriptKey = 'sk_live_SENTINEL_2';
const stepJwt = `eyJhbGciOiJub25lIn0.eyJzdWIiOiJTRU5USU5FTCJ9.${jwtSignature}`;
const stepBasic = `acc7user:${basicPassword}`;
const bodyPem = `-----BEGIN PRIVATE KEY-----
${pemBodyLine}
-----END PRIVATE KEY-----`;
const secretValues = {
  [secretVariables.environmentKey]: environmentKey,
  [secretVariables.environmentBearer]: bearerToken,
  [secretVariables.stepJwt]: stepJwt,
  [secretVariables.stepBasic]: stepBasic,
  [secretVariables.bodyPem]: bodyPem,
  [secretVariables.scriptKey]: scriptKey,
};
/** The pieces of every planted secret, so a leak of part of one (a PEM line, a JWT signature) is caught too. */
const secretFragments = [
  ...scanner.values,
  ...Object.values(secretValues),
  pemBodyLine,
  bearerToken,
  basicPassword,
  jwtSignature,
  slackPathSecret,
];

const fixturesRoot = join(repositoryRoot, 'test/fixtures/runscope');
const cardsFixture = join(repositoryRoot, 'test/fixtures/monitor/cards');
const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-f48-acceptance-7-'));
const daemonStart = new Date('2026-12-11T10:00:00.000Z');
const daemonPasses = 3;
let target: IScriptedServerHandle;
let slack: IScriptedServerHandle;

/** Plants the run scenarios' secrets in the environment the built CLI inherits. */
function plantSecrets(): void {
  for (const [name, value] of Object.entries(secretValues)) {
    vi.stubEnv(name, value);
  }
  vi.stubEnv(secretVariables.slackHook, `${slack.origin}/hook/${slackPathSecret}`);
}

beforeAll(async () => {
  const answers = <T>(response: T): T[] => Array.from({ length: 12 }, () => response);
  target = await createScriptedServer().start([
    {
      method: 'POST',
      path: '/echo',
      responses: answers({
        action: ScriptedAction.respond,
        status: 200,
        headers: { 'x-echoed-key': environmentKey },
        body: {
          key: environmentKey,
          bearer: `Bearer ${bearerToken}`,
          jwt: stepJwt,
          basic: stepBasic,
          privateKey: bodyPem,
          scriptKey,
        },
      }),
    },
  ]);
  slack = await createScriptedServer().start([
    {
      method: 'POST',
      path: `/hook/${slackPathSecret}`,
      responses: answers({ action: ScriptedAction.respond, status: 200, rawBody: 'ok' }),
    },
  ]);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await Promise.all([target.stop(), slack.stop()]);
  rmSync(scratchDirectory, { recursive: true, force: true });
});

/** @returns every file under a directory, as absolute paths. */
function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(directory, entry.name)) : [join(directory, entry.name)],
  );
}

/** @returns the export files of a Runscope bucket, as a user passes them. */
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

/** @returns the bodies the fake Slack received, as sent. */
function listSlackBodies(): string[] {
  return slack.listRecordedRequests().map(({ body }) => body);
}

/** Fails when a sentinel or any planted secret, or a piece of one, reached a file or an output. */
async function expectNoSecretLeak(
  files: readonly string[],
  texts: readonly string[],
  planted: readonly string[] = secretFragments,
): Promise<void> {
  const contents = [...texts, ...files.map((file) => readFileSync(file, 'utf8'))];
  expect(await scanner.scanFiles(files)).toEqual([]);
  expect(scanner.scanTexts(contents)).toEqual([]);
  expect(
    contents.flatMap((text, index) =>
      planted
        .filter((secret) => text.includes(secret))
        .map((secret) => `text ${String(index)}: ${secret}`),
    ),
  ).toEqual([]);
}

describe('f48-acceptance-7', () => {
  describe('monitor import runscope', () => {
    for (const bucket of [
      'checkout-bucket',
      'auth-chain-bucket',
      'scripted-bucket',
      'coverage-bucket',
    ]) {
      it(
        `writes no secret from the ${bucket.replace('-bucket', '')} export, in a file or in either output format`,
        async () => {
          const planted = JSON.parse(
            readFileSync(join(fixturesRoot, bucket, 'sentinels.json'), 'utf8'),
          ) as string[];
          const outputs: string[] = [];
          let written: string[] = [];
          for (const format of ['pretty', 'json']) {
            const out = join(scratchDirectory, `import-${bucket}-${format}`);
            const run = await runCli(repositoryRoot, [
              '--format',
              format,
              'monitor',
              'import',
              'runscope',
              ...listExportFiles(bucket),
              '--out',
              out,
            ]);
            expect(run.exitCode).toBe(0);
            outputs.push(run.stdout, run.stderr);
            written = [...written, ...listFiles(out)];
          }
          expect(planted.length).toBeGreaterThan(0);
          expect(written.length).toBeGreaterThan(0);
          await expectNoSecretLeak(written, outputs, [...secretFragments, ...planted]);
        },
        testTimeoutMs,
      );
    }
  });

  describe('monitor generate', () => {
    it(
      'writes no credential from the environment into a generated check',
      async () => {
        const credentials = {
          CARDS_TOKEN: 'sk_live_SENTINEL_3',
          CARDS_API_KEY: 'sk_live_SENTINEL_4',
          CARDS_USER: 'acc7user',
          CARDS_PASS: basicPassword,
        };
        for (const [name, value] of Object.entries(credentials)) {
          vi.stubEnv(name, value);
        }
        const out = join(scratchDirectory, 'generated');
        const run = await runCli(scratchDirectory, [
          '--config',
          join(cardsFixture, 'stainless.yml'),
          '--spec',
          join(cardsFixture, 'openapi.yml'),
          'monitor',
          'generate',
          '--out',
          out,
        ]);
        const files = listFiles(out);

        expect(run.exitCode).toBe(0);
        expect(files.length).toBeGreaterThan(0);
        await expectNoSecretLeak(
          files,
          [run.stdout, run.stderr],
          [...secretFragments, ...Object.values(credentials)],
        );
      },
      testTimeoutMs,
    );
  });

  describe('monitor run, explain and daemon', () => {
    /** The check that carries a secret in every place a secret can go, and fails so its evidence is printed. */
    const leakyCheck = [
      'name: leaky',
      'environment: prod',
      'schedule: { every: 1m }',
      'notify: every-run',
      `slack: { webhook: "{{env.${secretVariables.slackHook}}}" }`,
      'steps:',
      '  - name: send',
      '    request:',
      '      method: POST',
      '      path: /echo',
      '      headers:',
      `        X-Step-Jwt: "{{env.${secretVariables.stepJwt}}}"`,
      `        X-Basic: "Basic {{env.${secretVariables.stepBasic}}}"`,
      '      json:',
      `        privateKey: "{{env.${secretVariables.bodyPem}}}"`,
      '    scripts:',
      '      after: |',
      `        log('script key {{env.${secretVariables.scriptKey}}}');`,
      "        log('echoed', response.body);",
      '    assert:',
      '      - { source: status, is: equals, value: 200 }',
      '      - { source: json, path: "$.key", is: equals, value: "not-the-key" }',
      '',
    ].join('\n');

    /** Writes the check directory of a scenario: the check and its environments file. */
    function writeWorkspace(scenario: string): string {
      const root = join(scratchDirectory, scenario);
      const directory = join(root, 'monitors');
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, 'leaky.monitor.yml'), leakyCheck);
      writeFileSync(
        join(directory, 'environments.yml'),
        [
          'environments:',
          '  prod:',
          `    baseUrl: ${target.origin}`,
          '    headers:',
          `      X-Env-Key: "{{env.${secretVariables.environmentKey}}}"`,
          `      Authorization: "Bearer {{env.${secretVariables.environmentBearer}}}"`,
          '',
        ].join('\n'),
      );
      return root;
    }

    for (const format of ['pretty', 'json', 'junit']) {
      it(
        `prints, saves and sends no secret under --format ${format}`,
        async () => {
          plantSecrets();
          const root = writeWorkspace(`run-${format}`);
          const statePath = join(root, 'state.json');
          const reportPath = join(root, 'report.html');
          const run = await runCli(root, [
            '--format',
            format,
            'monitor',
            'run',
            '--dir',
            join(root, 'monitors'),
            '--state',
            statePath,
            '--report-file',
            reportPath,
          ]);

          expect(run.exitCode).toBe(1);
          expect(run.stdout).toContain('leaky');
          expect(existsSync(statePath)).toBe(true);
          expect(existsSync(reportPath)).toBe(true);
          expect(listSlackBodies().length).toBeGreaterThan(0);
          await expectNoSecretLeak(
            [statePath, reportPath],
            [run.stdout, run.stderr, ...listSlackBodies()],
          );
        },
        testTimeoutMs,
      );
    }

    it(
      'explains a saved json report without printing a secret',
      async () => {
        plantSecrets();
        const root = writeWorkspace('explain');
        const run = await runCli(root, [
          '--format',
          'json',
          'monitor',
          'run',
          '--dir',
          join(root, 'monitors'),
          '--state',
          join(root, 'state.json'),
          '--no-report-file',
          '--no-notify',
        ]);
        const savedReport = join(root, 'saved-report.json');
        writeFileSync(savedReport, run.stdout);
        const outputs: string[] = [];
        for (const format of ['pretty', 'json']) {
          const explained = await runCli(root, [
            '--format',
            format,
            'monitor',
            'explain',
            savedReport,
          ]);
          expect(explained.exitCode).toBe(0);
          expect(explained.stdout).toContain('leaky');
          outputs.push(explained.stdout, explained.stderr);
        }

        await expectNoSecretLeak([savedReport], outputs);
      },
      testTimeoutMs,
    );

    it(
      'saves, prints and sends no secret over fake-clock daemon passes',
      async () => {
        plantSecrets();
        const root = writeWorkspace('daemon');
        const statePath = join(root, 'state', 'state.json');
        const clock = new FakeClock(daemonStart);
        const core = createStainlexCore({
          clock,
          random: { nextFloat: () => 0.5 },
          monitorPartOverrides: {
            clock,
            monotonicClock: new FakeClock(),
            timer: new FakeTimer(clock),
            httpRequester: new LoopbackOnlyHttpRequester(new NodeHttpRequester(new FakeClock())),
            generatorVersion: '0.0.0',
          },
        });
        const request: IMonitorDaemonRequest = {
          checkDirectory: join(root, 'monitors'),
          statePath,
          environmentName: null,
          label: null,
          runnerIntervalMs: null,
          isNotifying: true,
          environment: {
            ...secretValues,
            [secretVariables.slackHook]: `${slack.origin}/hook/${slackPathSecret}`,
          },
          buildSource: {
            startDirectory: root,
            configOverride: null,
            specOverrides: [],
            isVerbose: false,
            allowRemoteRefs: false,
          },
        };
        const controller = new AbortController();
        const reports: IMonitorRunReport[] = [];
        const passFailures: string[] = [];
        await core.monitor.daemon(
          request,
          {
            onRun: (report) => {
              reports.push(report);
              if (reports.length === daemonPasses) {
                controller.abort();
              }
            },
            onPassFailed: (message) => passFailures.push(message),
          },
          controller.signal,
        );
        const savedReports = listFiles(join(root, 'state', 'reports'));

        expect(reports).toHaveLength(daemonPasses);
        expect(savedReports).toHaveLength(daemonPasses);
        expect(existsSync(statePath)).toBe(true);
        await expectNoSecretLeak(
          [statePath, ...savedReports],
          [
            ...reports.map((report) => JSON.stringify(report)),
            ...passFailures,
            ...listSlackBodies(),
          ],
        );
      },
      testTimeoutMs,
    );
  });
});
