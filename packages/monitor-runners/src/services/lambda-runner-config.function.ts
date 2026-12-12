import { runnerEnvironmentVariables } from '../constants/runner-environment.constant.js';
import { bundledReportsPrefix } from '../constants/bundled-runner.constant.js';
import { lambdaStateKey } from '../constants/lambda-runner.constant.js';
import type { ILambdaRunnerConfig } from '../interfaces/i-lambda-runner-config.js';
import { parseS3Location } from './s3-location.function.js';

/**
 * Reads one variable that must be set.
 *
 * @param variables - the function's environment variables.
 * @param name - the variable's name.
 * @param purpose - what the variable is for, for the message.
 * @returns the variable's value.
 * @throws Error naming the variable and its purpose, never its value, when it is unset or empty.
 */
function requireVariable(
  variables: Readonly<Record<string, string>>,
  name: string,
  purpose: string,
): string {
  const value = variables[name] ?? '';
  if (value === '') {
    throw new Error(`${name} is not set: ${purpose}`);
  }
  return value;
}

/**
 * Reads and checks the Lambda runner's configuration from its environment, once, at cold start (F48, M16 appendix §D.1).
 *
 * @param variables - the function's environment variables, from `IRunnerEnvironment`.
 * @param hasScripts - whether the bundle has scripts, which need Deno.
 * @returns the state path, the report directory, the named environment and the Deno binary.
 * @throws Error naming the variable, never its value, when `STAINLEX_MONITOR_BUCKET` is unset or empty or does not
 *   make an `s3://<bucket>/<key>` path, or when the bundle has scripts and `STAINLEX_TOOLCHAIN_DENO` is unset or empty.
 */
export function readLambdaRunnerConfig(
  variables: Readonly<Record<string, string>>,
  hasScripts: boolean,
): ILambdaRunnerConfig {
  const { bucket: bucketVariable, denoToolchain, environment } = runnerEnvironmentVariables;
  const bucket = requireVariable(
    variables,
    bucketVariable,
    'it names the S3 bucket of the state and reports',
  );
  const denoPath = hasScripts
    ? requireVariable(
        variables,
        denoToolchain,
        'this bundle has scripts, which run on the Deno layer',
      )
    : null;
  const statePath = `s3://${bucket}/${lambdaStateKey}`;
  if (parseS3Location(statePath).bucket !== bucket) {
    throw new Error(`${bucketVariable} is not a bucket name: it must hold no "/"`);
  }
  const environmentName = variables[environment] ?? '';
  return {
    statePath,
    reportDirectory: `s3://${bucket}/${bundledReportsPrefix}`,
    environmentName: environmentName === '' ? null : environmentName,
    denoPath,
  };
}
