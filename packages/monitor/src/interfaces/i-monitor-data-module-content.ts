import type { MonitorBundleTarget } from '../enums/monitor-bundle-target.enum.js';
import type { IApiModelSnapshot } from './i-api-model-snapshot.js';
import type { IBundledFile } from './i-bundled-file.js';

/**
 * What `renderMonitorDataModule` writes into a bundle's `monitor-data.mjs` (F48, M16 appendix §B.1): the data
 * exports of `IMonitorDataModule` as values, and the validator factory as source text.
 */
export interface IMonitorDataModuleContent {
  /** The runner the bundle is for. */
  target: MonitorBundleTarget;
  /** The stainlex CLI version. */
  cliVersion: string;
  /** The monitor files, sorted by path. */
  files: readonly IBundledFile[];
  /** The SDK-model snapshot, or `null`. */
  apiModel: IApiModelSnapshot | null;
  /** The `createPrecompiledValidators` function declaration, as `PrecompiledValidatorBuilderService.build` emits it. */
  validatorFactorySource: string;
  /** Whether any check has a script. */
  hasScripts: boolean;
}
