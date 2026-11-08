/**
 * The origins the fetch guard has seen, filled in as the SDK fetches. Unconfirmed name.
 */
export interface IFetchGuardOrigins {
  /** Every origin requested, refused ones included, once each, in first-use order. */
  requestedOrigins: string[];
  /** The origins refused because their host is not a fixture host, once each, in first-use order. */
  refusedOrigins: string[];
}
