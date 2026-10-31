/**
 * One diagnostic in `stainlex build --format json` output, as far as the cases read it.
 */
export interface ICliDiagnostic {
  /** The diagnostic code, for example `Config/NotYetHonoured`. */
  code: string;
  /** `fatal`, `error`, `warning` or `note`. */
  severity: string;
  /** The message. */
  message: string;
}
