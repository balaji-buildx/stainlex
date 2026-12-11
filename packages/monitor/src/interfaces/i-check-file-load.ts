import type { IDiagnostic } from '@stainlex/diagnostics';

import type { ILoadedCheck } from './i-loaded-check.js';
import type { IMonitorEnvironmentsFile } from './i-monitor-environments-file.js';

/** Everything one read of the monitors directory produced (appendix 2 §J.1). */
export interface ICheckFileLoad {
  /** Files without an Error, sorted by path. */
  checks: ILoadedCheck[];
  /** `monitors/environments.yml`; `null` when it is absent or invalid. */
  environments: IMonitorEnvironmentsFile | null;
  /** Every `{{env.NAME}}` `environments.yml` reads, sorted and without repeats; empty when `environments` is `null`. */
  environmentNames: string[];
  /** Every `Monitor/*` finding raised while loading, invalid files included. */
  diagnostics: IDiagnostic[];
}
