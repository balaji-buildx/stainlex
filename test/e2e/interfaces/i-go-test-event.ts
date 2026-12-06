/** One event of a `go test -json` run, the fields the M5b task 466 e2e reads (`go doc test2json`). */
export interface IGoTestEvent {
  /** What happened: `run`, `pass`, `fail`, `skip`, `output` and the rest. */
  Action: string;
  /** The package's import path, absent on a build-level event. */
  Package?: string;
  /** The test's name, absent on a package-level event. */
  Test?: string;
}
