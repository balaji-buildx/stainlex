import type { IMonitorWorkerEnv } from '../interfaces/i-monitor-worker-env.js';
import type { IRunnerEnvironment } from '../ports/runner-environment.port.js';

/**
 * The Workers runner's `IRunnerEnvironment`: the string values of the Worker's `env`, its `[vars]` and secrets (F48,
 * M16 appendix §A.3).
 *
 * @remarks
 * Workers has no `process.env`; a Worker reads its variables from the `env` its handler receives. The D1 and R2
 * bindings in it are objects, so they are left out, and `{{env.NAME}}` never resolves to one.
 */
export class WorkerBindingRunnerEnvironment implements IRunnerEnvironment {
  /** @param env - the `env` the `scheduled` handler received. */
  constructor(private readonly env: IMonitorWorkerEnv) {}

  /**
   * Reads the Worker's variables.
   *
   * @returns every binding that has a string value, by name; the D1, R2 and any other object binding are absent.
   */
  read(): Readonly<Record<string, string>> {
    return Object.fromEntries(
      Object.entries(this.env).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
  }
}
