/**
 * Builds a Workers runtime from one entry and refuses it when it imports or `require`s a Node built-in, calls
 * `__require`, `eval` or `new Function`, or names `Buffer`, `process` or `setImmediate`.
 *
 * @throws Error naming the entry and every finding; nothing is written then.
 */
export function buildWorkersRuntime(entryPoint: string, outFile: string): Promise<void>;

/**
 * Builds both prebuilt runtimes, `<outDirectory>/aws-lambda/index.mjs` and
 * `<outDirectory>/cloudflare-workers/index.mjs`, the same bytes on every run.
 *
 * @throws Error when the Workers runtime fails its scan.
 */
export function buildMonitorRuntimes(outDirectory: string): Promise<void>;
