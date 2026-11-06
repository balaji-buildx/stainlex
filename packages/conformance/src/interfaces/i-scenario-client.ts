import type { JsonValue } from '@stainlex/config';

/**
 * How a scenario constructs its client.
 */
export interface IScenarioClient {
  /**
   * Constructor options by config spelling: an option under `client_settings.opts`, or a neutral
   * built-in name (`api_key`, `max_retries`, `base_url`, `idempotency_key`).
   */
  options?: Record<string, JsonValue>;
  /** The child's environment, exactly; nothing else from the parent reaches it. */
  env?: Record<string, string>;
}
