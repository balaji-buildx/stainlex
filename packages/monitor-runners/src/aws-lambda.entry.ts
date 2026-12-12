import type { IRunOnceSummary } from '@stainlex/monitor';

export { ajvRuntimeHelpers } from './constants/ajv-runtime-helpers.constant.js';

/**
 * The AWS Lambda entry (M16 appendix §A.4), a placeholder until task 1021 builds it: the runtime build bundles this
 * file to `dist/runtime/aws-lambda/index.mjs`, whose `handler` the SAM template names.
 *
 * @returns never: the promise rejects, as the runner is not built yet.
 */
export function handler(): Promise<IRunOnceSummary> {
  return Promise.reject(
    new Error('The AWS Lambda monitor runner is not built yet (M16 task 1021).'),
  );
}
