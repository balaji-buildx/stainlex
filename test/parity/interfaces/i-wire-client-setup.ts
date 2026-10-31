/**
 * How a wire case builds each SDK's client. Both SDKs are always built the same way.
 */
export interface IWireClientSetup {
  /** The `maxRetries` client option, or `null` for the SDK's default. */
  maxRetries: number | null;
  /**
   * Whether the API key and base URL come from `ANTHROPIC_API_KEY` and `ANTHROPIC_BASE_URL`
   * instead of client options.
   */
  isFromEnvironment: boolean;
  /** Whether the base URL is a closed local port, to provoke a connection error. */
  isBaseUrlUnreachable: boolean;
}
