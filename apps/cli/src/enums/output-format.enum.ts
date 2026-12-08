/**
 * How the CLI prints a run's result (`--format`, F42).
 *
 * @remarks
 * `pretty` and `json` ship in M0. `jsonl` (task 501) prints one result object per line and is
 * accepted by `lint --watch` only; every other command refuses it as invalid usage. F42's `yaml`
 * has not landed, and `--format` refuses it as invalid usage rather than printing something else.
 */
export enum OutputFormat {
  pretty = 'pretty',
  json = 'json',
  jsonl = 'jsonl',
}
