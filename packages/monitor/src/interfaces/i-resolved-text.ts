/** A templated text after resolution. */
export interface IResolvedText {
  /** The text with every resolved template replaced; an unresolved one stays as written. */
  text: string;
  /** Names that no source held, in order of first appearance; `env.NAME` for an environment read. */
  unresolvedNames: readonly string[];
}
