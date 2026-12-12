import type { MonitorBundleTarget } from '../enums/monitor-bundle-target.enum.js';
import type { IAjvRuntimeHelpers } from './i-ajv-runtime-helpers.js';
import type { IApiModelSnapshot } from './i-api-model-snapshot.js';
import type { IBundledFile } from './i-bundled-file.js';
import type { IPrecompiledValidators } from './i-precompiled-validators.js';

/**
 * The exports of a bundle's `monitor-data.mjs` (F48, M16 appendix §B.1), in the order the module declares them: what
 * a runtime entry imports statically from beside itself.
 *
 * @remarks
 * The module imports nothing, so it never imports the runtime back: the entry passes the Ajv helpers it bundles to
 * {@link createPrecompiledValidators}. It holds no secret value, only `{{env.NAME}}` references, and no environment.
 */
export interface IMonitorDataModule {
  /** The runner the bundle was built for. */
  readonly target: MonitorBundleTarget;
  /** The stainlex CLI version that built the bundle, for the `user-agent`. */
  readonly cliVersion: string;
  /** Every check file and `environments.yml`, each under `bundledCheckDirectory`, sorted by path. */
  readonly files: readonly IBundledFile[];
  /**
   * The SDK-model snapshot (appendix §B.2), whatever environment the deploy names: carried when a check has a `call`
   * or `matchesSchema`, or reads a base URL, which an environment without one takes from the spec. `null` when no
   * check reads the model, or only base URLs do and it could not be built.
   */
  readonly apiModel: IApiModelSnapshot | null;
  /**
   * Builds the pre-compiled validators (appendix §B.3): Ajv's standalone code, with each of its runtime helpers read
   * from `helpers`.
   *
   * @param helpers - the Ajv runtime helpers the entry bundles.
   * @returns the check-file, environments-file and state validators, and the response validators by spec pointer.
   */
  createPrecompiledValidators(helpers: IAjvRuntimeHelpers): IPrecompiledValidators;
  /** Whether any check has a `before` or `after` script, so the Lambda entry runs them through the Deno layer. */
  readonly hasScripts: boolean;
}
