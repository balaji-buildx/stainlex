export { ajvRuntimeHelpers } from './constants/ajv-runtime-helpers.constant.js';

/**
 * The Cloudflare Workers entry (M16 appendix §A.4), a placeholder until task 1031 builds it: the runtime build bundles
 * this file to `dist/runtime/cloudflare-workers/index.mjs`, whose default export's `scheduled` the cron trigger calls.
 */
export default {
  /**
   * Answers a cron trigger.
   *
   * @returns never: the promise rejects, as the runner is not built yet.
   */
  scheduled(): Promise<void> {
    return Promise.reject(
      new Error('The Cloudflare Workers monitor runner is not built yet (M16 task 1031).'),
    );
  },
};
