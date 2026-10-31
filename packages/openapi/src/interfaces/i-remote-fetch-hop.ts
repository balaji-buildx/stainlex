/**
 * What one request of a remote fetch answered: a redirect to follow, or the document's body.
 */
export interface IRemoteFetchHop {
  /** Where the server redirected to, already checked to be `https:`, or `null` for a body. */
  redirectUrl: URL | null;
  /** The body as received; empty for a redirect. */
  rawBytes: Uint8Array;
}
