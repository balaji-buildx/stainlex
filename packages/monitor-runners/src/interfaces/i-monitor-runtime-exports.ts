import type { IAjvRuntimeHelpers } from './i-ajv-runtime-helpers.js';

/**
 * What every prebuilt runtime (`dist/runtime/<target>/index.mjs`) exports beside its entry's handler (M16 task 1009).
 */
export interface IMonitorRuntimeExports {
  /** The Ajv helpers a bundle's pre-compiled validators call. */
  readonly ajvRuntimeHelpers: IAjvRuntimeHelpers;
}
