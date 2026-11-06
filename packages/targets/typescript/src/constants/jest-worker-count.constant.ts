/** The most Jest workers the SDK test check runs, however many CPUs the machine has. */
const jestWorkerCeiling = 4;

/**
 * The number of Jest workers the SDK test check runs on a machine with the given CPU count.
 *
 * @remarks
 * `min(4, max(cpuCount - 1, 1))`. Jest's own default is `max(cpuCount - 1, 1)`, and an explicit
 * `--maxWorkers=N` is used as given, with no clamp to the CPU count. So the ceiling of 4 is applied
 * on top of that default, never in place of it: the check runs no more workers, and so uses no more
 * memory, than Jest would unaided. Each ts-jest worker type-checks the whole SDK, about 830 MB for
 * Cloudflare's 3,400 methods.
 *
 * @param cpuCount - the machine's CPU count, from `os.availableParallelism()`.
 * @returns the worker count, at least 1 and at most 4.
 */
export function resolveJestWorkerCount(cpuCount: number): number {
  return Math.min(jestWorkerCeiling, Math.max(cpuCount - 1, 1));
}
