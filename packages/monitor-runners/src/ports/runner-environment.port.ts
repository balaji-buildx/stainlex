/**
 * Where a serverless runner reads its variables from (F48, M16 appendix §A.3): the environment `runMonitorOnce`
 * receives, which `{{env.NAME}}` resolves against.
 *
 * @remarks
 * Lambda binds `ProcessRunnerEnvironment` (`services/process.runner-environment.ts`, the one file of this package
 * ESLint lets read `process.env`); Workers binds `WorkerBindingRunnerEnvironment`, built from the `env` binding object
 * and keeping its string values only.
 */
export interface IRunnerEnvironment {
  /**
   * Reads the runtime's variables.
   *
   * @returns every variable that has a string value, by name; one that is unset is absent.
   */
  read(): Readonly<Record<string, string>>;
}
