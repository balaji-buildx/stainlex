import type { IMappedBucketEnvironment } from './i-mapped-bucket-environment.js';
import type { IRunscopeSubtestTarget } from './i-runscope-subtest-target.js';

/** What the check assembler maps one test's steps with, beside the test itself (F48 task 961, 2026-12-12). */
export interface IRunscopeStepMappingContext {
  /** The environments whose scripts the check runs, the shared parent first. */
  levels: readonly IMappedBucketEnvironment[];
  /** Each subtest's target by `test_uuid` (`IMappedBucket.subtestTargets`). */
  subtestTargets: ReadonlyMap<string, IRunscopeSubtestTarget>;
}
