import type { IScriptedResponse } from './i-scripted-response.js';

/**
 * One route of the scripted server and the answers it gives, in order.
 */
export interface IScriptedRoute {
  /** The HTTP method, upper case. */
  method: string;
  /** The request path, without the query. */
  path: string;
  /** One per request, consumed in order. */
  responses: IScriptedResponse[];
}
