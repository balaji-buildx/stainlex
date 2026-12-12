import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { createStainlexCore } from '@stainlex/core';
import { MonitorBundleTarget } from '@stainlex/monitor';
import type { IWorkersScheduledModule } from '@stainlex/monitor-runners/test-support';

import type {
  IWorkersAcceptanceBundle,
  IWorkersAcceptanceBundleRequest,
} from '../interfaces/i-workers-acceptance-bundle.js';

/**
 * Runs `monitor bundle --target cloudflare-workers` through core, as the CLI does; a refusal is returned, not thrown,
 * so a spec can assert it.
 *
 * @param request - the scratch directory, the runtimes, the check directory and the bundle's name.
 * @returns the bundle's directory and what `monitor bundle` answered.
 */
export async function buildWorkersAcceptanceBundle(
  request: IWorkersAcceptanceBundleRequest,
): Promise<IWorkersAcceptanceBundle> {
  const { scratchRoot, runtimeDirectory, checkDirectory, name } = request;
  const directory = join(scratchRoot, name);
  mkdirSync(scratchRoot, { recursive: true });
  const outcome = await createStainlexCore({
    clock: { now: () => new Date() },
    random: { nextFloat: () => Math.random() },
  }).monitor.bundle({
    target: MonitorBundleTarget.cloudflareWorkers,
    checkDirectory,
    outputDirectory: directory,
    buildSource: {
      startDirectory: checkDirectory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
    },
    runtimeDirectory,
    toolchain: { resolve: () => join(scratchRoot, 'no-deno') },
    denoDirectory: join(scratchRoot, 'no-deno-dir'),
  });
  return { directory, outcome };
}

/**
 * Imports the bundle's own `index.mjs`, whose default export is the Worker.
 *
 * @param bundleDirectory - the bundle's root.
 * @returns the Worker's `scheduled` handler module.
 * @throws Error when the default export has no `scheduled` function.
 */
export async function importBundledWorker(
  bundleDirectory: string,
): Promise<IWorkersScheduledModule> {
  const runtime: unknown = await import(pathToFileURL(join(bundleDirectory, 'index.mjs')).href);
  if (
    typeof runtime !== 'object' ||
    runtime === null ||
    !('default' in runtime) ||
    typeof runtime.default !== 'object' ||
    runtime.default === null ||
    !('scheduled' in runtime.default) ||
    typeof runtime.default.scheduled !== 'function'
  ) {
    throw new Error('the bundle exports no default Worker with a scheduled function');
  }
  const { scheduled } = runtime.default;
  const worker = runtime.default;
  return {
    scheduled: (controller, env, context): void => {
      Reflect.apply(scheduled, worker, [controller, env, context]);
    },
  };
}
