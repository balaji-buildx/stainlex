/**
 * A method's `docs` block, as far as stainlex reads it (F34).
 *
 * @remarks
 * The config reference gives `docs` one key, `response_property` (`config-reference-resources.md`).
 */
export interface IMethodDocsConfig {
  /**
   * The response property snippets refer to, or `false` to log the whole response. The schema also
   * admits `true`, which the reference does not define, so it is read as unset.
   */
  readonly response_property?: string | boolean;
}
