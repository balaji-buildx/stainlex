/**
 * How long one check command (a target's lint or test step) may run before it is killed and
 * reported as failed: ten minutes.
 *
 * @remarks
 * A generous bound, far above what a generated SDK's `tsc` or Jest run needs, whose only job is to
 * turn a hung command into a finding instead of a build that never ends.
 */
export const checkCommandTimeoutMs = 600_000;
