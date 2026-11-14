/** Where a fixture's 10 M5 regenerations come from (M7 design §3.4, M5 paragraph). */
export enum FixtureRegeneration {
  /** The fixture is not regenerated. */
  none = 'none',
  /** Real successive upstream revisions (hypeman-go). */
  real = 'real',
  /** A committed list of spec patches, each marked synthetic. */
  synthetic = 'synthetic',
}
