import { fileURLToPath } from 'node:url';

/**
 * Where the package build writes the prebuilt runtimes (`tools/bundle-monitor-runtimes.mjs`): `dist/runtime`, holding
 * `aws-lambda/index.mjs` and `cloudflare-workers/index.mjs`, which `monitor bundle` copies (F48, M16 task 1011).
 *
 * @remarks
 * Resolved from this module, two levels under the package root in `src/constants/` and `dist/constants/` alike. No
 * runtime entry imports it, so `node:url` never reaches a runtime.
 */
export const monitorRuntimeDirectory = fileURLToPath(
  new URL('../../dist/runtime', import.meta.url),
);
