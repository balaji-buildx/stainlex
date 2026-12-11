/**
 * How the CLI prints a run's result (`--format`, F42).
 *
 * @remarks
 * `pretty` and `json` ship in M0. `jsonl` (task 501) prints one result object per line and is
 * accepted by `lint --watch`, `preview --watch` and `monitor daemon` only; every other command refuses it as invalid
 * usage. `junit` (F48) prints a JUnit XML report and is accepted by `monitor run` only. F42's `yaml`
 * has not landed, and `--format` refuses it as invalid usage rather than printing something else.
 */
export enum OutputFormat {
  pretty = 'pretty',
  json = 'json',
  jsonl = 'jsonl',
  junit = 'junit',
}
