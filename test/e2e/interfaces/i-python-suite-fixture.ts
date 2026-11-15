/** One fixture whose generated Python suite the M5a e2e runs (task 431). */
export interface IPythonSuiteFixture {
  /** The fixture's name, as the conformance fixtures name it. */
  name: string;
  /** Its directory, holding `openapi.yml` and `stainless.yml`. */
  directory: string;
  /** The pagination schemes kept in the SDK model; `null` keeps every one. */
  writtenSchemeNames: readonly string[] | null;
  /** The resources kept in the SDK model; `null` keeps every one. */
  writtenResourceNames: readonly string[] | null;
  /** The resource test files the SDK must have, each with a passing test, so no resource goes untested unseen. */
  resourceTestFileNames: readonly string[];
  /** How many tests the suite must pass, exactly, so a lost method or client variant fails it. */
  expectedPassed: number;
}
