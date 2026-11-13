import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';

import { EnvService, type IChildProcessOutcome, ScenarioOutcomeKind } from '@stainlex/core';
import { Ajv } from 'ajv';

import { conformanceResultSchema } from '../../apps/cli/src/schemas/conformance-result.schema.js';
import { runCli } from './e2e-support.js';

/**
 * The runtime matrix of F21 acceptance 1 (M2c task 120): which JS runtimes are present, and what
 * `stainlex conformance --runtime` reports on each. Split from `e2e-support.ts` because it is a
 * separate responsibility from the generic process helpers.
 */

/** One JS runtime the matrix looks for: its name and the executable found, or `null` when absent. */
export interface IRuntimeCandidate {
  /** `node 24`, `node 22`, `node 20`, `bun` or `deno`. */
  name: string;
  /** The absolute path of the executable, or `null` when the runtime was not found. */
  executable: string | null;
}

/** What the matrix records for one runtime: the scenario counts, or why it is a gap or an error. */
export interface IRuntimeMatrixEntry extends IRuntimeCandidate {
  /** The report's `<name> <--version output>`; empty for a gap and for a run that gave no report. */
  runtime: string;
  /** How many scenarios ran; `0` for a gap or an error. */
  total: number;
  /** How many passed (after the gating runtime's one rerun). */
  passed: number;
  /** How many failed (after the gating runtime's one rerun). */
  failed: number;
  /** Each scenario that still failed as `<id>: <its failures>`, in the report's order. */
  failures: string[];
  /**
   * Each scenario of the gating runtime that failed the first pass and passed its rerun, as
   * `<id>: <first failure's text>`. Recorded, never gating: it keeps a load flake visible.
   */
  flaky: string[];
  /** Whether the run exits `1`, or gave no report. */
  isFailing: boolean;
  /** Why the runtime was not run; an empty string when it was. */
  gap: string;
  /**
   * Why a run that started gave no report (a timeout, an exit other than `0` or `1`, output that
   * does not fit the result schema); an empty string otherwise. A non-gating runtime's error is
   * recorded here and never thrown (D64).
   */
  error: string;
}

/** Runs `stainlex conformance` with these arguments after its fixed ones; the stub point of tests. */
export type ConformanceInvoker = (args: readonly string[]) => Promise<IChildProcessOutcome>;

/**
 * The Node majors the matrix looks for besides the running one: 22 (M2b's matrix also ran it) and 20
 * (the TypeScript SDK floor, D96). Each is found through `STAINLEX_MATRIX_NODE<major>` or an nvm install.
 */
const matrixNodeMajors: readonly number[] = [22, 20];

/**
 * The most one full conformance run may take, ceiling, not a target: 119 scenarios take about 100 s
 * on an idle machine and the matrix shares the machine with other lanes. A run over it is recorded
 * as that runtime's error.
 */
const conformanceRunTimeoutMs = 600_000;

/** The file name of a runtime executable on this platform. */
const executableSuffix = process.platform === 'win32' ? '.exe' : '';

const ajv = new Ajv({ allErrors: true });
const validateConformanceResult = ajv.compile(conformanceResultSchema);

/**
 * Reads one environment variable through `EnvService`, matching its name case-insensitively
 * because Windows spells `PATH` as `Path`.
 *
 * @param name - the variable's upper-case name.
 * @returns its value, or an empty string when unset.
 */
export function readEnvironmentVariable(name: string): string {
  const environment = new EnvService().resolveChildEnvironment({});
  const key = Object.keys(environment).find((candidate) => candidate.toUpperCase() === name);
  return (key === undefined ? undefined : environment[key]) ?? '';
}

/**
 * Finds an executable on `PATH`. A `.cmd` shim is not an executable the runner accepts, so only
 * the real binary counts.
 *
 * @param name - the runtime's command name.
 * @returns its absolute path, or `null`.
 */
function findOnPath(name: string): string | null {
  const directories = readEnvironmentVariable('PATH')
    .split(delimiter)
    .filter((entry) => entry !== '');
  const found = directories
    .map((directory) => join(directory, `${name}${executableSuffix}`))
    .find((candidate) => existsSync(candidate));
  return found ?? null;
}

/**
 * Finds the newest nvm-managed Node of one major, the way M2b's runner is given it.
 *
 * @param major - the Node major.
 * @returns the path of its `node` executable, or `null` when nvm or that major is absent. Only
 *   nvm-windows is looked for (`NVM_HOME`, or `%LOCALAPPDATA%
vm`), so on Linux this is always
 *   `null`: CI names the executable through the environment instead.
 */
function findNvmNode(major: number): string | null {
  const nvmHomeVariable = readEnvironmentVariable('NVM_HOME');
  const nvmHome =
    nvmHomeVariable === '' ? join(readEnvironmentVariable('LOCALAPPDATA'), 'nvm') : nvmHomeVariable;
  if (!existsSync(nvmHome)) {
    return null;
  }
  const newest = readdirSync(nvmHome)
    .filter((entry) => entry.startsWith(`v${major}.`))
    .sort((left, right) => left.localeCompare(right, 'en', { numeric: true }))
    .at(-1);
  const executable = newest === undefined ? '' : join(nvmHome, newest, `node${executableSuffix}`);
  return existsSync(executable) ? executable : null;
}

/**
 * Finds the Node of one major: the executable `STAINLEX_MATRIX_NODE<major>` names when that file
 * exists, otherwise the newest nvm-windows install of the major.
 *
 * @param major - the Node major.
 * @returns the path of its `node` executable, or `null` when neither source has it.
 */
function findNodeOfMajor(major: number): string | null {
  const named = readEnvironmentVariable(`STAINLEX_MATRIX_NODE${major}`);
  return named !== '' && existsSync(named) ? named : findNvmNode(major);
}

/**
 * Looks for every runtime of the matrix without installing or fetching any (TS-13).
 *
 * @returns Node of the running major (always found, and the only gating one), Node 22, Node 20,
 *   Bun and Deno, in that order.
 */
export function discoverRuntimes(): IRuntimeCandidate[] {
  return [
    { name: `node ${process.versions.node.split('.')[0]}`, executable: process.execPath },
    ...matrixNodeMajors.map((major) => ({
      name: `node ${major}`,
      executable: findNodeOfMajor(major),
    })),
    { name: 'bun', executable: findOnPath('bun') },
    { name: 'deno', executable: findOnPath('deno') },
  ];
}

/**
 * Runs `stainlex conformance --isolated` through the built CLI under the matrix's own timeout.
 *
 * @param args - the arguments after `conformance --target typescript --isolated`.
 * @param cwd - where the CLI runs.
 * @returns how the child ended and what it printed.
 * @remarks
 * `--isolated` gives every run its own built fixtures, removed when it ends (OD-68(b)), so the
 * matrix never shares `packages/conformance/.fixtures/` with the M2a conformance file running at the
 * same time.
 */
export function runConformanceCli(
  cwd: string,
  args: readonly string[],
): Promise<IChildProcessOutcome> {
  return runCli(
    cwd,
    ['conformance', '--target', 'typescript', '--isolated', ...args, '--format', 'json'],
    conformanceRunTimeoutMs,
  );
}

/** One scenario's id and failures, as the conformance report lists them. */
interface IScenarioFailure {
  id: string;
  failures: string[];
}

/** What one conformance child gave: its report's facts, or why it gave none. */
interface IConformanceAttempt {
  runtime: string;
  total: number;
  isFailing: boolean;
  failedScenarios: IScenarioFailure[];
  error: string;
}

/**
 * Runs one conformance child and reads its report.
 *
 * @param invoke - runs the CLI.
 * @param args - the arguments after `conformance --target typescript --isolated`.
 * @returns the report's facts, or `error` set when the child timed out, exited other than `0` or
 *   `1`, or printed something that is not a conformance result. Never throws for those.
 */
async function attemptConformance(
  invoke: ConformanceInvoker,
  args: readonly string[],
): Promise<IConformanceAttempt> {
  const failedAttempt = (error: string): IConformanceAttempt => ({
    runtime: '',
    total: 0,
    isFailing: true,
    failedScenarios: [],
    error,
  });
  const outcome = await invoke(args);
  if (outcome.timedOut) {
    return failedAttempt(`timed out after ${conformanceRunTimeoutMs} ms`);
  }
  if (outcome.exitCode !== 0 && outcome.exitCode !== 1) {
    return failedAttempt(`exited ${outcome.exitCode}: ${outcome.output}`);
  }
  let report: unknown;
  try {
    report = JSON.parse(outcome.stdout);
  } catch {
    return failedAttempt(`printed no JSON: ${outcome.output}`);
  }
  if (!validateConformanceResult(report)) {
    return failedAttempt(
      `result does not fit its schema: ${ajv.errorsText(validateConformanceResult.errors)}`,
    );
  }
  return {
    runtime: report.runtime ?? '',
    total: report.results.length,
    isFailing: report.isFailing,
    failedScenarios: report.results
      .filter(({ outcome }) => outcome === ScenarioOutcomeKind.fail)
      .map(({ id, failures }) => ({ id, failures })),
    error: '',
  };
}

/**
 * Lists failed scenarios as `<id>: <failures>`.
 *
 * @param scenarios - the failed scenarios.
 * @returns one line each, in order.
 */
function describeFailures(scenarios: readonly IScenarioFailure[]): string[] {
  return scenarios.map(({ id, failures }) => `${id}: ${failures.join('; ')}`);
}

/** The gating runtime's failed scenarios after their one rerun each. */
interface IRerunOutcome {
  /** The scenarios that failed again, each with its rerun's own error when it had one. */
  stillFailed: IScenarioFailure[];
  /** The scenarios that passed the rerun, as `<id>: <first failure's text>`. */
  flaky: string[];
}

/**
 * Reruns each failed scenario once on its own through `--scenario`.
 *
 * @param invoke - runs the CLI.
 * @param runtimeArgs - the `--runtime` arguments of the first pass.
 * @param failedScenarios - the scenarios that failed the first pass.
 * @returns which passed (flaky) and which failed again.
 */
async function rerunFailedScenarios(
  invoke: ConformanceInvoker,
  runtimeArgs: readonly string[],
  failedScenarios: readonly IScenarioFailure[],
): Promise<IRerunOutcome> {
  const stillFailed: IScenarioFailure[] = [];
  const flaky: string[] = [];
  for (const scenario of failedScenarios) {
    const rerun = await attemptConformance(invoke, [...runtimeArgs, '--scenario', scenario.id]);
    if (rerun.error === '' && !rerun.isFailing) {
      flaky.push(`${scenario.id}: ${scenario.failures[0] ?? ''}`);
    } else {
      const rerunCause = rerun.error === '' ? [] : [`rerun: ${rerun.error}`];
      stillFailed.push({ id: scenario.id, failures: [...scenario.failures, ...rerunCause] });
    }
  }
  return { stillFailed, flaky };
}

/**
 * Runs the whole conformance suite on one runtime, or records its absence.
 *
 * @param candidate - the runtime.
 * @param isGating - whether this runtime gates (Node of the running major, D64). Its failed
 *   scenarios are rerun once each, alone through `--scenario`: one that then passes is recorded in
 *   `flaky` with its first failure's text and does not count as failed; one that fails again does.
 * @param invoke - runs the CLI; {@link runConformanceCli} in the suite, a stub in tests.
 * @returns its counts, or a gap entry when the runtime was not found, or an error entry when the
 *   run gave no report. A timeout, a bad exit or bad output never throws (D64).
 */
export async function runConformanceOnRuntime(
  candidate: IRuntimeCandidate,
  isGating: boolean,
  invoke: ConformanceInvoker,
): Promise<IRuntimeMatrixEntry> {
  const emptyEntry = {
    ...candidate,
    runtime: '',
    total: 0,
    passed: 0,
    failed: 0,
    failures: [],
    flaky: [],
    isFailing: false,
    gap: '',
    error: '',
  };
  if (candidate.executable === null) {
    return {
      ...emptyEntry,
      gap: 'not found on PATH, under nvm or through STAINLEX_MATRIX_NODE<major>',
    };
  }
  const runtimeArgs = ['--runtime', candidate.executable];
  const first = await attemptConformance(invoke, runtimeArgs);
  if (first.error !== '') {
    return { ...emptyEntry, isFailing: true, error: first.error };
  }
  const { stillFailed, flaky } = isGating
    ? await rerunFailedScenarios(invoke, runtimeArgs, first.failedScenarios)
    : { stillFailed: first.failedScenarios, flaky: [] };
  const failedScenarios = stillFailed;
  return {
    ...emptyEntry,
    runtime: first.runtime,
    total: first.total,
    passed: first.total - failedScenarios.length,
    failed: failedScenarios.length,
    failures: describeFailures(failedScenarios),
    flaky,
    isFailing: failedScenarios.length > 0,
  };
}
