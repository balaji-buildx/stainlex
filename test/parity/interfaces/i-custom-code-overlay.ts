/**
 * What a parity run laid over the new SDK from the baseline's custom-code directories (633's carried
 * ruling for TypeScript, task 639's for Go; P5), written to `custom-code.json` beside the result.
 */
export interface ICustomCodeOverlay {
  /** The baseline directories read, relative to the SDK's root. */
  directories: readonly string[];
  /** Each baseline file copied into the new SDK, relative to its root, sorted. */
  laidFiles: string[];
  /** Each baseline file left out because the new SDK already has one at its path, sorted. */
  collidingFiles: string[];
}
