/**
 * One entry of an environment's `integrations` (raw 10 section 1.2 names the list; the entry's keys are UNCONFIRMED).
 */
export interface IRunscopeIntegration {
  /** The integration's id. UNCONFIRMED. */
  id?: string;
  /** The integration's description, for example the channel it posts to. UNCONFIRMED. */
  description?: string;
  /** The integration kind, for example `slack`. UNCONFIRMED. */
  integration_type?: string;
  /** The integration's webhook URL. UNCONFIRMED. */
  webhook_url?: string;
}
