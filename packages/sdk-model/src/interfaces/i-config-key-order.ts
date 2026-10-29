/**
 * The source order of the keys in a loaded config.
 *
 * @remarks
 * Resource, method, model, environment and option order all come from here, never from
 * `Object.keys` on the validated config, which moves integer-like keys to the front (P3).
 */
export interface IConfigKeyOrder {
  /**
   * Lists the keys directly inside one mapping.
   *
   * @param parentTokens - the mapping's key path as tokens, for example `['resources', 'accounts',
   *   'methods']`.
   * @returns the child key names in the order the file writes them; empty when there are none.
   */
  listChildNames(parentTokens: readonly string[]): readonly string[];
}
