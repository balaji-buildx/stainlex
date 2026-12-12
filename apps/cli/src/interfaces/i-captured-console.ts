/** What a Worker printed to the console during a spec, as the lines of each call (a test fixture shape). */
export interface ICapturedConsole {
  /** Every line printed through any console method, in call order per method. */
  lines: () => string[];
  /** The lines printed through `console.error`. */
  errors: () => string[];
}
