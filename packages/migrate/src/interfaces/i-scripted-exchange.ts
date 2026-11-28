import type { IRecordedRequest } from './i-recorded-request.js';
import type { IScriptedResponse } from './i-scripted-response.js';

/**
 * What a scripted exchange through the recording proxy produced: what it recorded and what it
 * answered.
 */
export interface IScriptedExchange {
  /** Each call's recording, in call order. */
  recordings: IRecordedRequest[][];
  /** Each answer, in the order the requests were sent. */
  responses: IScriptedResponse[];
}
