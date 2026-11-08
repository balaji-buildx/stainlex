/**
 * The logger the driver gives the client when the input sets `captureLogs`: the four methods of the
 * SDK's `Logger` (F18 contract 8). Unconfirmed name.
 */
export interface IDriverLogger {
  /** Records an error line. */
  error(message: string, ...rest: unknown[]): void;
  /** Records a warning line. */
  warn(message: string, ...rest: unknown[]): void;
  /** Records an info line. */
  info(message: string, ...rest: unknown[]): void;
  /** Records a debug line. */
  debug(message: string, ...rest: unknown[]): void;
}
