import type { IMonitorApiModel } from './i-monitor-api-model.js';
import type { IRedactionSet } from './i-redaction-set.js';
import type { IResponseValidatorLookup } from './i-response-validator-lookup.js';
import type { IVariableScope } from './i-variable-scope.js';
import type { ISchemaValidatorSource } from '../ports/schema-validator-source.port.js';

/**
 * What one attempt of a check gives each of its steps (appendix 2 §J.2); built by `CheckRunService` from the check's
 * run context.
 */
export interface IStepContext {
  /** Built-ins, check and environment variables, extracted values and the environment. */
  scope: IVariableScope;
  /** The value of `{{baseUrl}}`; `null` when the check has none. */
  baseUrl: string | null;
  /** The selected environment's headers, applied before the step's own. */
  environmentHeaders: Readonly<Record<string, string>>;
  /** The identifying headers of this step's requests (user agent, check, step, attempt), under the environment's. */
  defaultHeaders: Readonly<Record<string, string>>;
  /** The check's `timeoutMs`, default 30000. */
  defaultTimeoutMs: number;
  /** The secrets to remove from every text the step reports; the run's one set. */
  redactionSet: IRedactionSet;
  /**
   * The check's own hosts, from its pre-flight: the only hosts its scripts may reach (task 959) and the only ones a
   * request's redirect may lead to besides the request's own host.
   */
  allowedHosts: readonly string[];
  /** The SDK model; `null` when no selected check needs it. */
  apiModel: IMonitorApiModel | null;
  /** Gives each response schema's validator. */
  validatorSource: ISchemaValidatorSource;
  /** Response validator lookups by spec pointer, owned by the run. */
  schemaCache: Map<string, IResponseValidatorLookup>;
}
