/**
 * Where a run's fixtures were built, and which of them the target's writer refused (M5 task 401).
 */
export interface IPreparedFixtures {
  /** Where the scenarios' fixtures were built. */
  builtFixturesDirectory: string;
  /**
   * The fixtures whose build the target's writer refused with `Unsupported/NotYetWritten`, each
   * holding a `notWritten` exception for the target; their scenarios are not run.
   */
  refusedFixtures: ReadonlySet<string>;
}
