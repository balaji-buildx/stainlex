/**
 * Gives the access token the Cloud Storage client sends (F48, M16 appendix §A.3).
 *
 * @remarks
 * `GcpMetadataTokenProvider` is the production adapter; specs bind a fixed token.
 */
export interface IGcpTokenProvider {
  /**
   * Gives a token that is still valid.
   *
   * @returns the OAuth access token; rejects, naming the cause and never a token, when none can be had.
   */
  getToken(): Promise<string>;
}
