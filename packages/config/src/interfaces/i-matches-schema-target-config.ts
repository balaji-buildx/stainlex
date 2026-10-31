/**
 * A transform target written as a schema match: every node deep-equal to a template schema (F5).
 */
export interface IMatchesSchemaTargetConfig {
  /** The JSONPath of the template schema. */
  readonly matches_schema?: string;
  /** JSONPaths of nodes left out of the match, usually the template itself. */
  readonly ignore?: string | readonly string[];
}
