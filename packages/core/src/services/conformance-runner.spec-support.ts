import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ContractRow,
  type ILoadedScenario,
  type IScenarioResult,
  ScenarioOutcomeKind,
} from '@stainlex/conformance';
import {
  type IChildProcessOutcome,
  type IConformanceDriver,
  type IToolchain,
  singleConformanceBuildVariants,
  singleConformanceRunVariants,
  ToolchainKind,
} from '@stainlex/writer-kit';

import type { IBuildOutcome } from '../interfaces/i-build-outcome.js';
import type { IConformanceRequest } from '../interfaces/i-conformance-request.js';

/** A build that passed with no findings. */
export const passingOutcome: IBuildOutcome = {
  diagnostics: [],
  isFailing: false,
  writtenTargets: [],
  failedTargets: [],
  error: null,
};

/** A child process that exited `0` and printed nothing. */
export const passingChildOutcome: IChildProcessOutcome = {
  exitCode: 0,
  signal: null,
  timedOut: false,
  spawnError: null,
  stdout: '',
  stderr: '',
  output: '',
  outputHead: '',
  outputChars: 0,
  isOutputCut: false,
};

/** A driver for the target `fake` that writes one file and compiles with `fake-compiler`. */
export const fakeDriver: IConformanceDriver = {
  target: 'fake',
  sdkDirectoryName: 'sdk',
  runVariants: singleConformanceRunVariants,
  buildVariants: singleConformanceBuildVariants,
  prepareCommands: () => [
    {
      command: 'fake-compiler/bin/compile',
      toolchain: ToolchainKind.nodePackage,
      args: ['--project', 'conformance'],
    },
  ],
  files: () => [{ path: 'conformance/src/driver.js', content: '// the driver\n' }],
  runCommand: (directory) => ({
    command: join(directory, 'build', 'driver.js'),
    toolchain: ToolchainKind.nodePackage,
    args: [],
  }),
};

/** A toolchain with only stainlex's own Node, as `ToolchainService` resolves `nodePackage`. */
export const nodeToolchain: IToolchain = { resolve: () => process.execPath };

/** An unfiltered run of the `fake` target on stainlex's own Node, in the shared directories. */
export const unfilteredRequest: IConformanceRequest = {
  target: 'fake',
  scenarioPatterns: null,
  runtime: null,
  isIsolated: false,
  buildVariant: null,
};

/**
 * A scenario as the loader returns it.
 *
 * @param id - its id.
 * @param fixture - the fixture it builds.
 * @param row - the contract row it sits in; `harness` when not given.
 * @returns the scenario, at `scenarios/<row>/<id>.yml`.
 */
export function createLoadedScenario(
  id: string,
  fixture: string,
  row: ContractRow = ContractRow.harness,
): ILoadedScenario {
  return {
    row,
    id,
    path: `packages/conformance/scenarios/${row}/${id}.yml`,
    scenario: {
      fixture,
      description: id,
      client: {},
      routes: [],
      calls: [],
      expect: { requests: [], outcomes: [] },
      divergences: [],
      targetExceptions: [],
    },
    fixtureEditions: [],
  };
}

/**
 * A passing result for a scenario.
 *
 * @param loaded - the scenario.
 * @returns its result.
 */
export function toPassedResult(loaded: ILoadedScenario): IScenarioResult {
  return {
    id: loaded.id,
    fixture: loaded.scenario.fixture,
    row: loaded.row,
    outcome: ScenarioOutcomeKind.pass,
    failures: [],
  };
}

/**
 * Writes a minimal source for each fixture the scenarios name, as the runner stages it before a
 * build: an empty `stainless.yml` and a `.stainless/workspace.json` naming it (M5 task 402).
 *
 * @param fixturesDirectory - where the fixtures are read from.
 * @param scenarios - the scenarios whose fixtures to write.
 */
export function writeFixtureSources(
  fixturesDirectory: string,
  scenarios: readonly ILoadedScenario[],
): void {
  for (const fixture of new Set(scenarios.map((loaded) => loaded.scenario.fixture))) {
    mkdirSync(join(fixturesDirectory, fixture, '.stainless'), { recursive: true });
    writeFileSync(join(fixturesDirectory, fixture, 'stainless.yml'), `# ${fixture}\n`);
    writeFileSync(
      join(fixturesDirectory, fixture, '.stainless', 'workspace.json'),
      '{ "stainless_config": "../stainless.yml" }\n',
    );
  }
}
