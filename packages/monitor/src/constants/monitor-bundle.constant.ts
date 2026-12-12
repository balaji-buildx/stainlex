import { MonitorBundleTarget } from '../enums/monitor-bundle-target.enum.js';
import type { IBundleTargetLayout } from '../interfaces/i-bundle-target-layout.js';

/** One mebibyte, the unit both runners state their size limits in. */
const mebibyte = 1024 * 1024;

/**
 * The directory every bundled monitor file sits under (F48, M16 appendix §B.1): a runner passes it as the check
 * directory, whatever `--dir` the bundle was built from, so no path of the build machine reaches the bundle.
 */
export const bundledCheckDirectory = 'monitors';

/** The bundle's data module, beside the runtime (appendix §B.1); the runtimes import it and never bundle it. */
export const bundleDataModuleFileName = 'monitor-data.mjs';

/** The prebuilt runtime's file, in `@stainlex/monitor-runners`' `dist/runtime/<target>/` and in the bundle. */
export const bundleRuntimeFileName = 'index.mjs';

/** What the bundle holds, written at the output directory's root (design §6 step 7). */
export const bundleSummaryFileName = 'bundle-summary.json';

/** Where the Lambda layer's parts go, relative to the output directory (appendix §B.1). */
export const lambdaLayerPaths = {
  /** The seeded Deno, Linux x64 (`tools/seeds/deno.json`). */
  denoBinary: 'layer/bin/deno',
  /** The seeded `DENO_DIR`, read-only on Lambda (spike 1001). */
  denoDirectory: 'layer/deno-dir',
  /** The Runscope shim Deno runs. */
  shim: 'layer/sandbox/runscope-shim.ts',
} as const;

/**
 * Each target's layout and limits (appendix §B.1; design §3 L-QUO and W-LIM): Lambda counts the function and its
 * layers unzipped against 250 MiB, Workers the uncompressed script against 64 MiB.
 */
export const bundleTargetLayouts: Readonly<Record<MonitorBundleTarget, IBundleTargetLayout>> = {
  [MonitorBundleTarget.awsLambda]: {
    functionDirectory: 'function',
    areScriptsSupported: true,
    sizeLimitBytes: 250 * mebibyte,
    sizeLimitText: '250 MiB unzipped for a function and its layers (AWS Lambda)',
  },
  [MonitorBundleTarget.cloudflareWorkers]: {
    functionDirectory: '',
    areScriptsSupported: false,
    sizeLimitBytes: 64 * mebibyte,
    sizeLimitText: '64 MiB for an uncompressed script (Cloudflare Workers)',
  },
};
