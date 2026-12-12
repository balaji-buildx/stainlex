/** A run report's name: its UTC start time with `:` as `-`, so the name is valid on every OS and sorts by time. */
const runReportNamePattern = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z\.html$/;

/**
 * Names a run's HTML report by the daemon's rule (F48, the "View full run" note; M16 appendix §A.2), shared by the
 * daemon and the serverless runners.
 *
 * @param startedAt - when the run started, from `IClock`.
 * @returns `<UTC time>.html` with every `:` as `-`, such as `2026-01-01T00-00-00.000Z.html`.
 */
export function toRunReportName(startedAt: Date): string {
  return `${startedAt.toISOString().replaceAll(':', '-')}.html`;
}

/**
 * Whether a name is one {@link toRunReportName} gives, so pruning leaves every other file alone.
 *
 * @param name - a file or object name, without its directory.
 * @returns `true` for a run report's name.
 */
export function isRunReportName(name: string): boolean {
  return runReportNamePattern.test(name);
}
