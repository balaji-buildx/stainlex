/** The most conformance scenarios that run at once, however many CPUs there are (unconfirmed name). */
const maxConformanceConcurrency = 4;

/**
 * How many conformance scenarios run at once: one CPU is left for stainlex and the scripted
 * servers, at least one scenario runs, and never more than four.
 *
 * @param cpus - the CPUs available, from `os.availableParallelism()`.
 * @returns `min(4, max(cpus - 1, 1))`.
 */
export function resolveConformanceConcurrency(cpus: number): number {
  return Math.min(maxConformanceConcurrency, Math.max(cpus - 1, 1));
}
