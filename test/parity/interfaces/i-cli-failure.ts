/**
 * The deliberate failure that stopped a build, in `--format json` output.
 */
export interface ICliFailure {
  /** The failure's code, for example `unwritableSdkModel`. */
  code: string;
  /** The message. */
  message: string;
}
