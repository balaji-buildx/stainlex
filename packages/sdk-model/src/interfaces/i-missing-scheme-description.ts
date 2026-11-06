/**
 * Why a scheme a requirement, option or config entry names is unusable, and what to do (F11).
 */
export interface IMissingSchemeDescription {
  /** A clause that follows the name, for example `which is not valid and was skipped (see ...)`. */
  reason: string;
  /** The suggested edit. */
  fix: string;
}
