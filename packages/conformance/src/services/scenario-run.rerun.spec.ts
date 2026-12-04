import { ToolchainKind } from '@stainlex/writer-kit';
import { Ajv } from 'ajv';
import { describe, expect, it, vi } from 'vitest';

import { stallRerunLimit } from '../constants/gap-tolerance.constant.js';
import { CallMode } from '../enums/call-mode.enum.js';
import { ContractRow } from '../enums/contract-row.enum.js';
import { GapKind } from '../enums/gap-kind.enum.js';
import { ScenarioOutcomeKind } from '../enums/scenario-outcome-kind.enum.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import type { IDriverRunOutcome } from '../interfaces/i-driver-run-outcome.js';
import type { ILoadedScenario } from '../interfaces/i-loaded-scenario.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IScenarioResult } from '../interfaces/i-scenario-result.js';
import type { IScenarioRunContext } from '../interfaces/i-scenario-run-context.js';
import type { IScriptedServer } from '../ports/scripted-server.port.js';
import {
  recordedRequest,
  requestLogComparisonService,
} from './request-log-comparison.spec-support.js';
import { ScenarioRunService } from './scenario-run.service.js';

/** The run context every test uses. */
const context: IScenarioRunContext = {
  target: 'typescript',
  fixtureDirectory: '/fixtures/basic',
  executable: '/runtimes/node',
  runCommand: { command: 'driver.js', toolchain: ToolchainKind.nodePackage, args: [] },
};

/** A clean driver exit whose report matches the scenario's one call. */
const driverOutcome: IDriverRunOutcome = {
  reportText: JSON.stringify({
    outcomes: [{ result: { id: 'a' } }],
    requestedOrigins: [],
    refusedOrigins: [],
    faults: [],
    logs: [],
  }),
  exitCode: 0,
  isTimedOut: false,
  outputExcerpt: '',
};

/** One retried call: a 503, then a 200, with one backoff gap of base 500 ms. */
const retryScenario: ILoadedScenario = {
  row: ContractRow.retries,
  id: 'retry-gap',
  path: 'packages/conformance/scenarios/retries/retry-gap.yml',
  fixtureEditions: [],
  scenario: {
    fixture: 'basic',
    description: 'One retry with one backoff gap.',
    client: {},
    routes: [
      {
        method: 'GET',
        path: '/items',
        responses: [
          { action: ScriptedAction.respond, status: 503 },
          { action: ScriptedAction.respond, status: 200, body: { id: 'a' } },
        ],
      },
    ],
    calls: [{ target: 'items.list', args: {}, mode: CallMode.await }],
    expect: {
      requests: [
        { method: 'GET', path: '/items' },
        { method: 'GET', path: '/items' },
      ],
      gaps: [{ from: 0, to: 1, kind: GapKind.backoff, baseMs: 500 }],
      outcomes: [{ result: { id: 'a' } }],
    },
    divergences: [],
    targetExceptions: [],
  },
};

/**
 * The log of one attempt: the 503 answered at 1000 ms, the retry stamped `gapMs` later, its arrival
 * window `stampLatenessMs` wide.
 */
function attemptLog(gapMs: number, stampLatenessMs: number): IRecordedRequest[] {
  const receivedAtMs = 1000 + gapMs;
  return [
    recordedRequest({
      path: '/items',
      receivedAtMs: 990,
      earliestReceivedAtMs: 980,
      respondedAtMs: 1000,
    }),
    recordedRequest({
      path: '/items',
      receivedAtMs,
      earliestReceivedAtMs: receivedAtMs - stampLatenessMs,
    }),
  ];
}

/**
 * Runs the retry scenario against a fake server whose attempts log the given gaps in turn.
 *
 * @param attempts - each attempt's `[gapMs, stampLatenessMs]`.
 * @returns the result, and how many times the server was started.
 */
async function runAttempts(
  attempts: ReadonlyArray<[number, number]>,
): Promise<[IScenarioResult, number]> {
  const logs = attempts.map(([gapMs, stampLatenessMs]) => attemptLog(gapMs, stampLatenessMs));
  let startCount = 0;
  const scriptedServer: IScriptedServer = {
    start: () => {
      const log = logs[startCount] ?? [];
      startCount += 1;
      return Promise.resolve({
        origin: 'http://127.0.0.1:1',
        listRecordedRequests: () => log,
        settle: () => Promise.resolve(true),
        stop: () => Promise.resolve(),
      });
    },
  };
  const run = vi.fn(() => Promise.resolve(driverOutcome));
  const service = new ScenarioRunService(
    scriptedServer,
    { run },
    requestLogComparisonService,
    new Ajv(),
  );
  return [await service.run(retryScenario, context), startCount];
}

describe('ScenarioRunService re-runs a stall-inconclusive gap', () => {
  it('a clean gap runs once and passes, with no rerunCount', async () => {
    const [result, startCount] = await runAttempts([[480, 15]]);

    expect(result).toMatchObject({ outcome: ScenarioOutcomeKind.pass, failures: [] });
    expect(result.rerunCount).toBeUndefined();
    expect(startCount).toBe(1);
  });

  it('a stall on attempt 1 and a clean attempt 2 passes, with rerunCount 1', async () => {
    const [result, startCount] = await runAttempts([
      [900, 300],
      [480, 15],
    ]);

    expect(result).toMatchObject({
      outcome: ScenarioOutcomeKind.pass,
      failures: [],
      rerunCount: 1,
    });
    expect(startCount).toBe(2);
  });

  it('stalls on every attempt fail as inconclusive after stallRerunLimit re-runs', async () => {
    const [result, startCount] = await runAttempts([
      [900, 300],
      [1000, 400],
      [820, 200],
    ]);

    expect(result).toMatchObject({
      outcome: ScenarioOutcomeKind.fail,
      rerunCount: stallRerunLimit,
      failures: [
        "gap 0 (request 0 to 1, backoff 500 ms): inconclusive: an event-loop stall of 200 ms covered the retry's arrival (expected 350 to 750 ms, got 820 ms)",
      ],
    });
    expect(startCount).toBe(stallRerunLimit + 1);
  });

  it('a doubled delay with no stall fails at once and is never re-run', async () => {
    const [result, startCount] = await runAttempts([
      [1000, 15],
      [480, 15],
    ]);

    expect(result).toMatchObject({
      outcome: ScenarioOutcomeKind.fail,
      failures: ['gap 0 (request 0 to 1, backoff 500 ms): expected 350 to 750 ms, got 1000 ms'],
    });
    expect(result.rerunCount).toBeUndefined();
    expect(startCount).toBe(1);
  });

  it('a doubled delay under a stall on every attempt never passes', async () => {
    const [result] = await runAttempts([
      [1000, 300],
      [1000, 300],
      [1000, 300],
    ]);

    expect(result.outcome).toBe(ScenarioOutcomeKind.fail);
    expect(result.failures[0]).toContain('inconclusive');
  });
});
