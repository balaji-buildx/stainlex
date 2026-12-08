/**
 * Where a target's public-API tests live, and which files of those paths are tests: what the
 * baseline compile check lays over a new build's output (design §3.1.4).
 */
export interface IBaselineTestLayout {
  /**
   * The paths, relative to the SDK repository's root, that hold the tests: a directory (`tests`) or a
   * single file (`tests/test_client.py`). `.` is the root itself, for a language whose tests sit
   * beside the code.
   */
  readonly directories: readonly string[];
  /** Matches the repository path (forward slashes) of a file that is a test. */
  readonly filePattern: RegExp;
}
