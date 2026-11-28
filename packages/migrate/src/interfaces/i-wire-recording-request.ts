import type { IToolCommand } from '@stainlex/writer-kit';

/**
 * One wire recording (output parity §5): a spec served by the mock server, the recording proxy in
 * front of it, and a test suite run through the proxy once per directory.
 */
export interface IWireRecordingRequest {
  /** The OpenAPI spec the mock server serves. */
  readonly specPath: string;
  /** The port the mock server listens on, on `127.0.0.1`. */
  readonly mockPort: number;
  /**
   * The port the proxy listens on, on `127.0.0.1`. One proxy serves every directory, so the `host`
   * header each test sends is the same in every recording.
   */
  readonly proxyPort: number;
  /**
   * The SDK trees to run the suite in, in order: the baseline SDK, then the new SDK with the
   * baseline's tests laid over it. Each is only read.
   */
  readonly suiteDirectories: readonly string[];
  /** The suite's commands, run in each directory in order (`pythonWireCommands`, `goWireCommands`). */
  readonly commands: readonly IToolCommand[];
  /**
   * Variables every command gets besides the proxy's origin, such as Go's offline module settings.
   * Empty when none.
   */
  readonly environment: Readonly<Record<string, string>>;
}
