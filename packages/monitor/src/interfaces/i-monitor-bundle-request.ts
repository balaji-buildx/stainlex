import type { IToolchain } from '@stainlex/writer-kit';

import type { MonitorBundleTarget } from '../enums/monitor-bundle-target.enum.js';
import type { IMonitorBuildSource } from './i-monitor-build-source.js';

/**
 * What `monitor bundle` asks for (F48, M16 design §6, plan pre-flight P11).
 *
 * @remarks
 * The monitor package imports neither core nor `@stainlex/monitor-runners`, so the CLI resolves what lives there: the
 * prebuilt runtimes, the toolchain that finds the seeded Deno and the seeded `DENO_DIR`.
 */
export interface IMonitorBundleRequest {
  /** The runner to bundle for (`--target`). */
  target: MonitorBundleTarget;
  /** The directory of the check files (`--dir`), as given. */
  checkDirectory: string;
  /** The directory the bundle is written to (`--out`); it must be absent or empty. */
  outputDirectory: string;
  /** Where the SDK model comes from, when a check reads it (a `call`, `matchesSchema` or a base URL from the spec). */
  buildSource: IMonitorBuildSource;
  /**
   * The directory of the prebuilt runtimes, `@stainlex/monitor-runners`' `dist/runtime`: it holds
   * `<target>/index.mjs`, which the bundle copies byte for byte.
   */
  runtimeDirectory: string;
  /**
   * Finds the seeded Deno, as `monitor run` does (core's `ToolchainService`, `STAINLEX_TOOLCHAIN_DENO`). It is asked
   * only when an `aws-lambda` check has a script, so a bundle with no script needs no Deno.
   */
  toolchain: IToolchain;
  /** The seeded `DENO_DIR` (`STAINLEX_DENO_DIR`, core's `EnvService.resolveDenoDirectory`); read only for the layer. */
  denoDirectory: string;
}
