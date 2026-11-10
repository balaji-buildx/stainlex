/**
 * What the auth guess needs besides the spec.
 */
export interface IAuthGuessInput {
  /** The `--org` value, or `null` to derive `<ORG>` from `info.title`. */
  org: string | null;
  /** The enabled targets, by name (`typescript`), each of which gets its newest edition. */
  targets: readonly string[];
}
