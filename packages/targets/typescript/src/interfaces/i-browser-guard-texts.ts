/**
 * The parts of the written browser guard that differ between `disallow` and `dangerous_allow` (F21
 * acceptance 6, M2c task 117). Each is empty under `disallow`, which has no opt-in.
 */
export interface IBrowserGuardTexts {
  /** The sentence the default error text ends with, naming the opt-in, with its leading space. */
  message: string;
  /** The clause the method's doc comment ends with, naming the opt-in. */
  doc: string;
  /** The method's parameter, the caller's `dangerouslyAllowBrowser`. */
  parameter: string;
  /** The test of that parameter, written before the runtime check and joined to it with `&&`. */
  condition: string;
}
