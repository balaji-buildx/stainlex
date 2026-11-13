import { createSourcePositionsModule } from '@stainlex/source-positions';
import { ToolchainKind } from '@stainlex/writer-kit';
import { describe, expect, it, vi } from 'vitest';

import type * as GapToleranceModule from '../constants/gap-tolerance.constant.js';
import { createConformanceModule } from '../conformance.module.js';
import { CallMode } from '../enums/call-mode.enum.js';
import { ContractRow } from '../enums/contract-row.enum.js';
import { ResponseEnd } from '../enums/response-end.enum.js';
import { ScenarioOutcomeKind } from '../enums/scenario-outcome-kind.enum.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import type { IDriverRunOutcome } from '../interfaces/i-driver-run-outcome.js';
import type { IDriverRunRequest } from '../interfaces/i-driver-run-request.js';
import type { ILoadedScenario } from '../interfaces/i-loaded-scenario.js';
import type { IScenarioResult } from '../interfaces/i-scenario-result.js';
import type { IScenarioRunContext } from '../interfaces/i-scenario-run-context.js';

// A short band, so the timeout case does not wait the real 5000 ms.
vi.mock('../constants/gap-tolerance.constant.js', async (importOriginal) => ({
  ...(await importOriginal<typeof GapToleranceModule>()),
  responseSettleTimeoutMs: 150,
}));

const context: IScenarioRunContext = {
  target: 'typescript',
  fixtureDirectory: '/fixtures/basic',
  executable: '/runtimes/node',
  runCommand: {
    command: '/fixtures/basic/build/conformance/src/driver.js',
    toolchain: ToolchainKind.nodePackage,
    args: [],
  },
};

/**
 * Builds a scenario with one `chunks` route that expects the response to have ended `finished`.
 *
 * @returns the loaded scenario.
 */
function chunkedScenario(): ILoadedScenario {
  return {
    row: ContractRow.harness,
    id: 'chunked',
    path: 'packages/conformance/scenarios/harness/chunked.yml',
    scenario: {
      fixture: 'basic',
      description: 'One chunked response.',
      client: {},
      routes: [
        {
          method: 'GET',
          path: '/stream',
          responses: [
            { action: ScriptedAction.chunks, status: 200, chunks: ['a', 'b'], chunkDelayMs: 5000 },
          ],
        },
      ],
      calls: [{ target: 'items.stream', args: {}, mode: CallMode.await }],
      expect: {
        requests: [{ method: 'GET', path: '/stream', responseEnd: ResponseEnd.finished }],
        outcomes: [{}],
      },
      divergences: [],
      targetExceptions: [],
    },
    fixtureEditions: [],
  };
}

/**
 * Runs the chunked scenario with a driver that reads the first chunk, then exits its run without
 * closing the stream until `closeAfterMs` has passed.
 *
 * @param closeAfterMs - how long after reading the first chunk the client aborts.
 * @returns the scenario result.
 */
function runWithClient(closeAfterMs: number): Promise<IScenarioResult> {
  const { scenarioRunService: service } = createConformanceModule(
    createSourcePositionsModule().yamlSourceService,
    {
      run: async (request: IDriverRunRequest): Promise<IDriverRunOutcome> => {
        const controller = new AbortController();
        const response = await fetch(`${request.input.serverOrigin}/stream`, {
          signal: controller.signal,
        });
        await response.body?.getReader().read();
        setTimeout(() => {
          controller.abort();
        }, closeAfterMs);
        return {
          reportText: JSON.stringify({
            outcomes: [{}],
            requestedOrigins: [],
            refusedOrigins: [],
            faults: [],
            logs: [],
          }),
          exitCode: 0,
          isTimedOut: false,
          outputExcerpt: '',
        };
      },
    },
  );
  return service.run(chunkedScenario(), context);
}

describe('ScenarioRunService settle', () => {
  it('waits for a client that closes after the driver returned, then reads closedByClient', async () => {
    const result = await runWithClient(30);

    expect(result.failures).toEqual([
      "request 0 responseEnd: expected 'finished', got 'closedByClient'",
    ]);
  });

  it('adds an explicit failure, never a pass, when the response does not settle in the band', async () => {
    const result = await runWithClient(2000);

    expect(result.outcome).toBe(ScenarioOutcomeKind.fail);
    expect(result.failures).toContain("request 0 responseEnd: expected 'finished', got 'null'");
    expect(result.failures).toContain(
      'a response did not settle within 150 ms of the driver exiting',
    );
  });
});
