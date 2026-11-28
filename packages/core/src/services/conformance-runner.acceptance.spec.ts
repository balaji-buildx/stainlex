import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ContractRow, defaultConformanceDirectories } from '@stainlex/conformance';
import { afterAll, describe, expect, it } from 'vitest';

import { createStainlexCore } from '../core.module.js';
import { CryptoRandom } from './crypto.random.js';
import { SystemClock } from './system.clock.js';

/**
 * How long the run may take: one fixture built through the pipeline and its driver compiled with
 * tsc, under the load of parallel worktrees (the `unit` project's 90 s, with room for the compile).
 */
const runTimeoutMs = 180_000;

/** The id of the scenario the spec adds, which no scenario under `packages/conformance` has. */
const addedScenarioId = 'f20-acceptance-5';

/**
 * A scenario no shipped scenario is: a `POST` with a JSON body on the existing `basic` fixture, in
 * the existing `await` mode, so the shipped driver needs no new call shape.
 */
const addedScenarioYaml = [
  'fixture: basic',
  "description: 'F20 acceptance 5: a scenario added on an existing fixture and mode passes with the driver unchanged.'",
  'client: { options: { api_key: test-key } }',
  'routes:',
  '  - method: POST',
  '    path: /accounts',
  '    responses: [{ action: respond, status: 200, body: { id: acc_2, name: Ann } }]',
  'calls: [{ target: accounts.create, args: { name: Ann }, mode: await }]',
  'expect:',
  '  requests:',
  '    - method: POST',
  '      path: /accounts',
  '      body: { json: { name: Ann } }',
  '  outcomes: [{ result: { id: acc_2, name: Ann } }]',
  'divergences: []',
  '',
].join('\n');

/**
 * F20 acceptance 5: adding a scenario changes no target's driver code. The pipeline is created on
 * a temporary scenarios directory holding one new scenario, with the package's own fixtures, and the
 * shipped TypeScript driver runs it unchanged. The built fixtures stay the package's: a fixture's
 * `.stainless/workspace.json` writes its SDK there, so they go with the fixtures.
 */
describe('conformance runner acceptance (F20)', () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-conformance-runner-'));
  const scenariosDirectory = join(temporaryRoot, 'scenarios');
  mkdirSync(join(scenariosDirectory, ContractRow.client), { recursive: true });
  writeFileSync(
    join(scenariosDirectory, ContractRow.client, `${addedScenarioId}.yml`),
    addedScenarioYaml,
    'utf8',
  );
  const core = createStainlexCore({
    clock: new SystemClock(),
    random: new CryptoRandom(),
    conformanceDirectories: { ...defaultConformanceDirectories, scenariosDirectory },
  });

  afterAll(async () => {
    await core.stop();
    rmSync(temporaryRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it(
    'f20-acceptance-5: a new scenario on basic in an existing mode passes with the driver unchanged',
    async () => {
      const report = await core.runConformance({
        target: 'typescript',
        scenarioPatterns: [addedScenarioId],
        runtime: null,
        isIsolated: false,
        buildVariant: null,
      });

      expect(report.results.map(({ row, id, failures }) => ({ row, id, failures }))).toEqual([
        { row: ContractRow.client, id: addedScenarioId, failures: [] },
      ]);
      expect(report.isFailing).toBe(false);
    },
    runTimeoutMs,
  );
});
