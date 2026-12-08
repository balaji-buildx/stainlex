/**
 * What the recording proxy answered to one scripted request.
 */
export interface IScriptedResponse {
  /** The HTTP status. */
  status: number;
  /** The `content-type` it answered with, or `null` for none. */
  contentType: string | null;
  /** The body as text. */
  body: string;
}
