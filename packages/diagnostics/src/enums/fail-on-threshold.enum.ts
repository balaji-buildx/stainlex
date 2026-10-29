/**
 * The `--fail-on` threshold: the lowest severity at which a run exits non-zero.
 *
 * @remarks
 * It is a CLI flag and a CI-action input, never a `stainless.yml` key. `never` is the one value
 * that is not a severity: it switches failing off entirely.
 */
export enum FailOnThreshold {
  never = 'never',
  note = 'note',
  warning = 'warning',
  error = 'error',
  fatal = 'fatal',
}
