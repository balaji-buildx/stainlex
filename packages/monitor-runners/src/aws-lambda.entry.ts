import type { IRunOnceSummary } from '@stainlex/monitor';

/**
 * The AWS Lambda entry (M16 appendix §A.4), a placeholder until task 1021 builds it: the runtime build bundles this
 * file to `dist/runtime/aws-lambda/index.mjs`, whose `handler` the SAM template names. `handler` is the runtime's
 * only export.
 *
 * @returns never: the promise rejects, as the runner is not built yet.
 */
export function handler(): Promise<IRunOnceSummary> {
  return Promise.reject(
    new Error('The AWS Lambda monitor runner is not built yet (M16 task 1021).'),
  );
}
