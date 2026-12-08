/**
 * Which of the three output parity checks found a difference (output parity §3–§5, M7 design §3.4).
 */
export enum ParityCheckKind {
  /** Check 1: the baseline's public-API tests, compiled against the new SDK and run on the mock. */
  compiledTests = 'compiledTests',
  /** Check 2: the classified public surface diff. */
  surface = 'surface',
  /** Check 3: the wire recordings of the baseline's tests, run against both SDKs. */
  wire = 'wire',
}
