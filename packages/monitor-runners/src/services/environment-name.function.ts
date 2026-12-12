import { runnerEnvironmentVariables } from '../constants/runner-environment.constant.js';

/**
 * Reads the named environment every check of a serverless run uses (F48, M16 appendix §D, the user's ruling of
 * 2026-12-12): `STAINLEX_MONITOR_ENVIRONMENT`, as `--env` is on the CLI. Shared by the Lambda and Workers entries, and free of
 * Node, so every runner reads it the same way.
 *
 * @param variables - the runner's variables, from `IRunnerEnvironment`.
 * @returns the environment's name; `null`, for each check's own, when the variable is unset or empty.
 */
export function readEnvironmentName(variables: Readonly<Record<string, string>>): string | null {
  const environmentName = variables[runnerEnvironmentVariables.environment] ?? '';
  return environmentName === '' ? null : environmentName;
}
