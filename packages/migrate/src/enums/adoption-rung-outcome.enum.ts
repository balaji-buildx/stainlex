/**
 * What one rung of `adopt`'s input-pinning ladder found (F46, M7 design §3.3 step 2).
 */
export enum AdoptionRungOutcome {
  /** Rung 1: `--spec` and `--config` name the candidate the later rungs check. */
  candidate = 'candidate',
  /** Rung 2: both `.stats.yml` hashes equal the candidate's raw-byte MD5s, which pins it. */
  pinned = 'pinned',
  /** The rung's check held, but it does not pin on its own. */
  passed = 'passed',
  /** Rung 4: exactly one config-repo commit fits the window; pinned by date, pending a reason. */
  datePaired = 'date-paired',
  /** The rung's check did not hold. */
  failed = 'failed',
  /** The rung did not apply; its detail says why. */
  skipped = 'skipped',
}
