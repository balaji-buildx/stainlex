/**
 * The two rewrites `stainlex migrate --write` offers (compatibility mode §2 and §5); nothing else is
 * ever written.
 */
export enum MigrationRewriteKind {
  /** The first-line `yaml-language-server` comment is pointed at stainlex's schema. */
  schemaComment = 'schemaComment',
  /** `targets.node` is renamed `targets.typescript`. */
  nodeTarget = 'nodeTarget',
}
