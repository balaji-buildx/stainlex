/**
 * Where the CLI hears that it is being interrupted: the process itself in production, an
 * `EventEmitter` in specs.
 */
export interface ISignalSource {
  /**
   * Calls `listener` the next time the signal arrives.
   *
   * @param signal - for example `SIGINT`.
   * @param listener - what to do.
   */
  once(signal: NodeJS.Signals, listener: () => void): void;
  /**
   * Removes a listener added with {@link once}.
   *
   * @param signal - the signal it listens for.
   * @param listener - the listener.
   */
  off(signal: NodeJS.Signals, listener: () => void): void;
}
