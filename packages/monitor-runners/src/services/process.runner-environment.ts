import type { IRunnerEnvironment } from '../ports/runner-environment.port.js';

/**
 * The Lambda runner's `IRunnerEnvironment`: the function's own environment variables (F48, M16 appendix §A.3).
 *
 * @remarks
 * The one file of this package ESLint lets read `process.env`; the runtime has no core, so no `EnvService`.
 */
export class ProcessRunnerEnvironment implements IRunnerEnvironment {
  /**
   * Reads the process's variables.
   *
   * @returns every variable that has a string value, by name; one that is unset is absent.
   */
  read(): Readonly<Record<string, string>> {
    return Object.fromEntries(
      Object.entries(process.env).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
  }
}
