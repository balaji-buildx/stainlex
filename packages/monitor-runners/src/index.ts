/**
 * Entry point of `@stainlex/monitor-runners`, the serverless runners of the monitor (F48, M16 design §5.3).
 *
 * Exports the runner environment port, the names of the variables the runners read, the Ajv helpers every runtime
 * entry bundles and passes to its data module's validator factory, and where the prebuilt runtimes are. The runtimes themselves are built by `tools/bundle-monitor-runtimes.mjs` into `dist/runtime/`.
 */
export type { IRunnerEnvironment } from './ports/runner-environment.port.js';
export { runnerEnvironmentVariables } from './constants/runner-environment.constant.js';
export { ajvRuntimeHelpers } from './constants/ajv-runtime-helpers.constant.js';
export { monitorRuntimeDirectory } from './constants/monitor-runtime-directory.constant.js';
