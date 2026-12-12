/**
 * The test a Runscope subtest step runs, as the import resolves it (F48, 2026-12-12): an imported test's check, or
 * a stub check for a test the import does not include.
 */
export interface IRunscopeSubtestTarget {
  /** The subtest's `test_uuid`. */
  uuid: string;
  /** The subtest's `bucket_key`, the bucket the test is in; `''` when the step has none. */
  bucketKey: string;
  /** The check a `use` step names: the imported test's, or `runscope-test-<uuid>` for a stub. */
  checkName: string;
  /** Whether the test is in the import (its `trigger_url` uuid is the `test_uuid`); `false` means a stub is written. */
  isImported: boolean;
}
