import type { Ajv, ValidateFunction } from 'ajv';

import type { ICheckPreflight } from './i-check-preflight.js';
import type { IMonitorApiModel } from './i-monitor-api-model.js';
import type { IMonitorEnvironmentConfig } from './i-monitor-environment-config.js';

/**
 * What one check run shares across its attempts (F48, appendix 2 §J.2); `CheckRunService` builds each attempt's
 * `IStepContext` from it.
 */
export interface ICheckRunContext {
  /** The check's base URL, missing environment names, redaction set and pre-flight diagnostics. */
  preflight: ICheckPreflight;
  /** The process environment core passes in (appendix §H row 4). */
  environment: Readonly<Record<string, string>>;
  /** The selected environment's variables and headers (appendix A.5); `null` when there is none. */
  environmentConfig: IMonitorEnvironmentConfig | null;
  /** The SDK model, loaded at most once per run and only when a check needs it. */
  apiModel: IMonitorApiModel | null;
  /** The run's one Ajv instance. */
  ajv: Ajv;
  /** Compiled response schemas by spec pointer: the same Map for every check of the run. */
  schemaCache: Map<string, ValidateFunction>;
}
