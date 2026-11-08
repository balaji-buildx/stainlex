import type { JsonValue } from '@stainlex/config';

import type { ScriptedAction } from '../enums/scripted-action.enum.js';
import type { IScriptedBinary } from './i-scripted-binary.js';
import type { IWebSocketStep } from './i-web-socket-step.js';

/**
 * What the scripted server does with one request.
 *
 * @remarks
 * `respond` needs `status`; `delayHeaders` needs `status` and `delayMs`; `chunks` needs `status` and
 * `chunks`; `hang`, `resetSocket` and `refuse` take no other key. `body` and `rawBody` are mutually
 * exclusive. `chunks` and `chunkDelayMs` are only for `chunks`, which takes no `body`, `rawBody` or
 * `delayMs`. `binary` needs `status` and `binary`, the one action that takes `binary`, and takes no
 * other body key nor `delayMs`. `webSocket` needs `webSocket`, the one action that takes it, and takes
 * no status, header or body key.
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
  /** The body pieces of a `chunks` action, each written as is with no content-type added. */
  chunks?: string[];
  /** How long a `chunks` action waits between two chunks, in milliseconds; 0 when absent. */
  chunkDelayMs?: number;
  /** The byte-cycle body of a `binary` action. */
  binary?: IScriptedBinary;
  /** The server's steps of a `webSocket` action, run in order once the upgrade is accepted. */
  webSocket?: IWebSocketStep[];
}
