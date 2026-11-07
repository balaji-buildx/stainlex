import type {
  IConformanceDirectories,
  ILoadedScenario,
  IScenarioResult,
  IScenarioRunContext,
} from '@stainlex/conformance';
import type { IConformanceDriver } from '@stainlex/writer-kit';

import type { IBuildRequest } from './i-build-request.js';
import type { IBuildWithModel } from './i-build-with-model.js';
import type { IChildProcessOutcome } from './i-child-process-outcome.js';
import type { IChildProcessRequest } from './i-child-process-request.js';

/**
 * The collaborators of `ConformanceRunnerService`, grouped so the constructor stays within the
 * parameter cap (unconfirmed name). Its fixture and built-fixture directories are the run's
 * `IConformanceDirectories`; the scenarios directory is read by `loadScenarios`.
 */
export interface IConformanceRunnerParts extends Pick<
  IConformanceDirectories,
  'fixturesDirectory' | 'builtFixturesDirectory'
> {
  /** Builds one fixture's SDK through the pipeline and returns the model it wrote from. */
  buildWithModel: (request: IBuildRequest) => Promise<IBuildWithModel>;
  /** Loads every scenario, sorted by path. */
  loadScenarios: () => Promise<ILoadedScenario[]>;
  /** Runs one scenario against a built fixture's driver. */
  runScenario: (loaded: ILoadedScenario, context: IScenarioRunContext) => Promise<IScenarioResult>;
  /** Runs a driver's compile command: core's one child-process service. */
  runChildProcess: (request: IChildProcessRequest) => Promise<IChildProcessOutcome>;
  /** Finds a package, or a file inside one, in stainlex's own installation. */
  resolveInstalledPath: (target: string, specifier: string) => string;
  /** Every target's conformance driver. */
  drivers: readonly IConformanceDriver[];
  /** The CPUs available, which bound how many scenarios run at once. */
  cpuCount: number;
  /** How long a driver's compile may run, in milliseconds. */
  compileTimeoutMs: number;
}
