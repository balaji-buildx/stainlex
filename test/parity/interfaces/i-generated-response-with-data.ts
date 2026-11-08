/**
 * What the generated SDK's `withResponse()` resolves to.
 */
export interface IGeneratedResponseWithData {
  /** The parsed body. */
  data: unknown;
  /** The raw response. */
  response: Response;
  /** The request's ID, read from the response header; `null` when the response has none. */
  request_id: string | null;
}
