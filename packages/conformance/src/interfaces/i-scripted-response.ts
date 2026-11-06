import type { JsonValue } from '@stainlex/config';

import type { ScriptedAction } from '../enums/scripted-action.enum.js';

/**
 * What the scripted server does with one request.
 *
 * @remarks
 * `respond` needs `status`; `delayHeaders` needs `status` and `delayMs`; `hang`, `resetSocket` and
 * `refuse` take no other key. `body` and `rawBody` are mutually exclusive.
 */
export interface IScriptedResponse {
  /** What to do. */
  action: ScriptedAction;
  /** The status code to answer with. */
  status?: number;
  /** Response headers. */
  headers?: Record<string, string>;
  /** Serialised as JSON, with `content-type: application/json` unless `headers` sets one. */
  body?: JsonValue;
  /** Sent exactly as written. */
  rawBody?: string;
  /** How long `delayHeaders` holds the headers back, in milliseconds. */
  delayMs?: number;
}
