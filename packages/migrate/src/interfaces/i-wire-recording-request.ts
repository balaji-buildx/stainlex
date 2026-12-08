import type { IToolCommand } from '@stainlex/writer-kit';

import type { IWireRecordingTree } from './i-wire-recording-tree.js';

/**
 * One wire recording (output parity §5): a spec served by the mock server, the recording proxy in
 * front of it, and a test suite run through the proxy once per tree.
 *
 * @remarks
 * There are no ports: the mock and the proxy each take a free ephemeral port on `127.0.0.1`, so two
 * recordings never collide.
 */
export interface IWireRecordingRequest {
  /** The OpenAPI spec the mock server serves. */
  readonly specPath: string;
  /**
   * The SDK trees to run the suite in, in order: the baseline SDK, then the new SDK with the
   * baseline's tests laid over it. One proxy serves every tree, so the `host` header each test sends
   * is the same in every recording.
   */
  readonly trees: readonly IWireRecordingTree[];
  /** The suite's commands, run in each tree in order (`pythonWireCommands`, `goWireCommands`). */
  readonly commands: readonly IToolCommand[];
  /**
   * Variables every command in every tree gets besides the proxy's origin, such as Go's offline
   * module settings. Empty when none.
   */
  readonly environment: Readonly<Record<string, string>>;
}
