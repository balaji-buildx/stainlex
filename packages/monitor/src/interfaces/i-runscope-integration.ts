/**
 * One entry of an environment's `integrations` (raw 10 section 1.2 names the list; the entry's keys are UNCONFIRMED).
 */
export interface IRunscopeIntegration {
  /** The integration kind, for example `slack`. UNCONFIRMED. */
  integration_type?: string;
  /** The integration's webhook URL. UNCONFIRMED. */
  webhook_url?: string;
}
