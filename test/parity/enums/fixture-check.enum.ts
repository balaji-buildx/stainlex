/** The output parity checks a fixture can run (output parity §1; M7 design §3.4). */
export enum FixtureCheck {
  /** Compile the baseline's old tests, then run them on the mock. */
  check1 = 'check1',
  /** The classified public surface diff. */
  check2 = 'check2',
  /** Wire recordings. Never run for a tier C fixture (D103 item 1). */
  check3Wire = 'check3Wire',
}
