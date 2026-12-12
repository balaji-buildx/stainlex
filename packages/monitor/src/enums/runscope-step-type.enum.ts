/**
 * The Runscope `step_type` values raw 10 section 1.2 names. `request` is the only one confirmed by an export; the
 * newer types are in `runscopeNewerStepTypes`.
 */
export enum RunscopeStepType {
  /** An HTTP request. */
  request = 'request',
  /** A wait. */
  pause = 'pause',
  /** A conditional or loop; no phase 1 equivalent. */
  condition = 'condition',
  /** A call to another test; no phase 1 equivalent. */
  subtest = 'subtest',
  /** A Ghost Inspector step; needs a connected account. */
  ghost = 'ghost',
}
