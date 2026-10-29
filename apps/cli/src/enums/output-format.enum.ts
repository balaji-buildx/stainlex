/**
 * How the CLI prints a run's result (`--format`, F42).
 *
 * @remarks
 * M0 ships `pretty` and `json`. F42's `jsonl` and `yaml` land with the rest of F42 in phase 1, and
 * until then `--format` refuses them as invalid usage rather than printing something else.
 */
export enum OutputFormat {
  pretty = 'pretty',
  json = 'json',
}
