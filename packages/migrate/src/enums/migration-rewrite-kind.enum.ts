/**
 * The rewrite `stainlex migrate --write` offers (compatibility mode §5); nothing else is ever
 * written. The `$schema` comment rewrite (§2) is deferred until stainlex's schema location is
 * decided.
 */
export enum MigrationRewriteKind {
  /** `targets.node` is renamed `targets.typescript`. */
  nodeTarget = 'nodeTarget',
}
