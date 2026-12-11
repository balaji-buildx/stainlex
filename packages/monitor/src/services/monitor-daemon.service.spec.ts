import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { IMonitorDaemonRequest } from '../interfaces/i-monitor-daemon-request.js';
import type { IMonitorRunListener } from '../interfaces/i-monitor-run-listener.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorRunReport } from '../interfaces/i-monitor-run-report.js';
import type { ISlackDelivery } from '../interfaces/i-slack-delivery.js';
import type { ISlackDeliveryOutcome } from '../interfaces/i-slack-delivery-outcome.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';
import type { ISlackNotifier } from '../ports/slack-notifier.port.js';
import type { ITimer } from '../ports/timer.port.js';
import { FakeClock, FakeTimer } from '../test-support/fake-time.spec-support.js';
import { RefusingScriptSandbox } from '../test-support/refusing-script-sandbox.spec-support.js';
import { buildCheckFileLoader, writeMonitorDirectory } from './check-file-loader.spec-support.js';
import { CheckRunService } from './check-run.service.js';
import { JsonFileMonitorStateStore } from './json-file.monitor-state-store.js';
import { MonitorDaemonService } from './monitor-daemon.service.js';
import { MonitorRunService } from './monitor-run.service.js';
import { NotificationService } from './notification.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';
import { StepExecutorService } from './step-executor.service.js';

const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;
const startInstant = new Date('2026-01-01T00:00:00.000Z');
const slackHook = 'https://hooks.example.test/services/T000/B000/daemon';

/** Answers every request with a 200; each exchange takes `durationMs` of fake time and may call a hook first. */
class ScriptedRequester implements IHttpRequester {
  /** When each request started, in milliseconds after the start instant. */
  readonly startedAtMs: number[] = [];

  inFlight = 0;

  maxInFlight = 0;

  constructor(
    private readonly clock: FakeClock,
    private readonly durationMs = 0,
    private readonly onSend: (sendNumber: number) => void = () => undefined,
  ) {}

  send(): Promise<IMonitorHttpExchange> {
    this.startedAtMs.push(this.clock.nowMs());
    this.inFlight += 1;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    this.onSend(this.startedAtMs.length);
    this.clock.advance(this.durationMs);
    this.inFlight -= 1;
    return Promise.resolve({
      status: 200,
      headers: {},
      body: new Uint8Array(),
      timeMs: this.durationMs,
      failure: null,
    });
  }
}

/** Accepts and records every Slack post. */
class RecordingSlackNotifier implements ISlackNotifier {
  readonly deliveries: ISlackDelivery[] = [];

  post(delivery: ISlackDelivery): Promise<ISlackDeliveryOutcome> {
    this.deliveries.push(delivery);
    return Promise.resolve({ isDelivered: true, status: 200, retryAfterMs: null, reason: null });
  }
}

/** A fake timer that aborts the daemon once the clock reaches a deadline. */
class DeadlineTimer implements ITimer {
  constructor(
    private readonly inner: FakeTimer,
    private readonly clock: FakeClock,
    private readonly deadlineMs: number,
    private readonly controller: AbortController,
  ) {}

  async wait(durationMs: number, signal: AbortSignal): Promise<void> {
    await this.inner.wait(durationMs, signal);
    if (this.clock.nowMs() >= this.deadlineMs) {
      this.controller.abort();
    }
  }
}

/** One daemon over a fresh check directory, with its fakes. */
interface IDaemonHarness {
  directory: string;
  clock: FakeClock;
  controller: AbortController;
  notifier: RecordingSlackNotifier;
  reports: IMonitorRunReport[];
  statePath: string;
  reportDirectory: string;
}

/** A check that runs every minute, requests one URL and posts every run to Slack. */
const everyMinuteCheck = [
  'name: heartbeat',
  'schedule: { every: 1m }',
  'notify: every-run',
  'slack: { webhook: "{{env.SLACK_HOOK}}" }',
  'steps:',
  '  - request: { method: GET, url: "https://api.example.test/ok" }',
  '    assert:',
  '      - { source: status, is: equals, value: 200 }',
  '',
].join('\n');

/** Builds the harness over a directory holding the one every-minute check. */
function buildHarness(): IDaemonHarness {
  const directory = writeMonitorDirectory({ 'heartbeat.monitor.yml': everyMinuteCheck });
  const controller = new AbortController();
  const reports: IMonitorRunReport[] = [];
  return {
    directory,
    clock: new FakeClock(startInstant),
    controller,
    notifier: new RecordingSlackNotifier(),
    reports,
    statePath: join(directory, 'state', 'state.json'),
    reportDirectory: join(directory, 'state', 'reports'),
  };
}

/**
 * Runs the daemon until its controller aborts; each completed run's report lands in `harness.reports`, and
 * `stopAfterRuns` aborts after that many completed runs.
 */
async function runDaemon(
  harness: IDaemonHarness,
  requester: IHttpRequester,
  timer: ITimer,
  stopAfterRuns: number | null,
): Promise<void> {
  const stateStore = new JsonFileMonitorStateStore();
  const runService = new MonitorRunService(
    buildCheckFileLoader(),
    new CheckRunService(
      new StepExecutorService(requester, timer, new RefusingScriptSandbox()),
      timer,
      harness.clock,
      '1.2.3',
    ),
    new NotificationService(harness.notifier, timer, new SecretRedactionService()),
    {
      clock: harness.clock,
      stateStore,
      loadApiModel: { load: (): Promise<null> => Promise.resolve(null) },
    },
  );
  const daemon = new MonitorDaemonService(runService, buildCheckFileLoader(), {
    clock: harness.clock,
    timer,
    stateStore,
  });
  const request: IMonitorDaemonRequest = {
    checkDirectory: harness.directory,
    statePath: harness.statePath,
    environmentName: null,
    label: null,
    runnerIntervalMs: null,
    isNotifying: true,
    environment: { SLACK_HOOK: slackHook },
    buildSource: {
      startDirectory: harness.directory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
    },
  };
  const listener: IMonitorRunListener = {
    onRun: (report: IMonitorRunReport): void => {
      harness.reports.push(report);
      if (harness.reports.length === stopAfterRuns) {
        harness.controller.abort();
      }
    },
  };
  await daemon.run(request, listener, harness.controller.signal);
}

/** The daemon's saved report files, oldest first. */
function listReportFiles(harness: IDaemonHarness): string[] {
  return existsSync(harness.reportDirectory) ? readdirSync(harness.reportDirectory).sort() : [];
}

/** The report file name of a run started `offsetMs` after the start instant. */
function reportNameAt(offsetMs: number): string {
  return `${new Date(startInstant.getTime() + offsetMs).toISOString().replaceAll(':', '-')}.html`;
}

/** The state file's `lastRunAt` of the one check. */
function readLastRunAt(harness: IDaemonHarness): string | undefined {
  return new JsonFileMonitorStateStore().read(harness.statePath).state.checks[0]?.lastRunAt;
}

describe('MonitorDaemonService (F48, task 944)', () => {
  it('runs a 1-minute check 1 440 times in 24 hours with no missed run', async () => {
    const harness = buildHarness();
    const timer = new DeadlineTimer(
      new FakeTimer(harness.clock),
      harness.clock,
      dayMs,
      harness.controller,
    );
    await runDaemon(harness, new ScriptedRequester(harness.clock), timer, null);

    expect(harness.reports).toHaveLength(1440);
    const startTimes = harness.reports.map(({ startedAt }) => Date.parse(startedAt));
    expect(
      startTimes.every((time, index) => time === startInstant.getTime() + index * minuteMs),
    ).toBe(true);
    const checks = harness.reports.flatMap((report) => report.checks);
    expect(
      checks.every(({ missedRuns, overlapSkipped }) => missedRuns === 0 && overlapSkipped === 0),
    ).toBe(true);
    expect(readLastRunAt(harness)).toBe('2026-01-01T23:59:00.000Z');
  }, 180_000);

  it('never starts a check that is still running', async () => {
    const harness = buildHarness();
    const requester = new ScriptedRequester(harness.clock, 150_000);
    await runDaemon(harness, requester, new FakeTimer(harness.clock), 2);

    expect(requester.maxInFlight).toBe(1);
    expect(requester.startedAtMs).toEqual([0, 150_000]);
  });

  it("keeps the last completed run's state on SIGTERM", async () => {
    const harness = buildHarness();
    const requester = new ScriptedRequester(harness.clock, 0, (sendNumber) => {
      if (sendNumber === 2) {
        harness.controller.abort();
      }
    });
    await runDaemon(harness, requester, new FakeTimer(harness.clock), null);

    expect(harness.reports).toHaveLength(1);
    expect(readLastRunAt(harness)).toBe('2026-01-01T00:00:00.000Z');
    expect(listReportFiles(harness)).toEqual([reportNameAt(0)]);
  });

  it('sends no message for a run interrupted by shutdown', async () => {
    const harness = buildHarness();
    const requester = new ScriptedRequester(harness.clock, 0, (sendNumber) => {
      if (sendNumber === 2) {
        harness.controller.abort();
      }
    });
    await runDaemon(harness, requester, new FakeTimer(harness.clock), null);

    expect(requester.startedAtMs).toEqual([0, minuteMs]);
    expect(harness.notifier.deliveries).toHaveLength(1);
  });

  it('reports overlapSkipped in the next run', async () => {
    const harness = buildHarness();
    await runDaemon(
      harness,
      new ScriptedRequester(harness.clock, 150_000),
      new FakeTimer(harness.clock),
      2,
    );

    expect(harness.reports.map((report) => report.checks[0]?.overlapSkipped)).toEqual([0, 1]);
  });

  it('keeps only the newest 20 reports', async () => {
    const harness = buildHarness();
    mkdirSync(harness.reportDirectory, { recursive: true });
    writeFileSync(join(harness.reportDirectory, 'notes.txt'), 'kept');
    await runDaemon(
      harness,
      new ScriptedRequester(harness.clock),
      new FakeTimer(harness.clock),
      25,
    );

    const expected = Array.from({ length: 20 }, (_, index) => reportNameAt((index + 5) * minuteMs));
    expect(listReportFiles(harness)).toEqual([...expected, 'notes.txt']);
  });

  it('names the saved report path in the Slack card when there is no CI run URL', async () => {
    const harness = buildHarness();
    await runDaemon(harness, new ScriptedRequester(harness.clock), new FakeTimer(harness.clock), 1);

    const savedPath = join(harness.reportDirectory, reportNameAt(0));
    expect(existsSync(savedPath)).toBe(true);
    expect(harness.notifier.deliveries).toHaveLength(1);
    expect(harness.notifier.deliveries[0]?.body.text).toContain(
      `Full report saved at ${savedPath}.`,
    );
  });
});
