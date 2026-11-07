/**
 * A file argument as the harness passes it to the driver, under `$file` in a call's `args` (M2b task
 * 64, MB-17). Unconfirmed name.
 *
 * @remarks
 * Mirrors `IDriverFileArgument` in `@stainlex/conformance` (see `i-json-value.ts`), which
 * `mirrored-types.spec.ts` checks key for key. The harness's scenario runner has already written the
 * file. `source` is the text of the harness's `FileSource`: `path`, `bytes` or `stream`.
 */
export interface IDriverFileArgument {
  /** The written file, as an absolute operating-system path. */
  path: string;
  /** The file name the SDK sends. */
  name: string;
  /** The content type passed to `toFile`; none when absent. */
  type?: string;
  /** How the driver hands the file to the SDK. */
  source: string;
}

/**
 * An `args` value that is a file argument: an object whose only key is `$file`. Mirrors
 * `IDriverFileArgumentValue` in `@stainlex/conformance`. Unconfirmed name.
 */
export interface IDriverFileArgumentValue {
  /** The file argument. */
  $file: IDriverFileArgument;
}
