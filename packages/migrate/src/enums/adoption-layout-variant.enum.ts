/**
 * The shapes of Stainless-generated repository that `stainlex adopt` handles (repo adoption §1,
 * "Real repos vary"). Which signals pick each one is stainlex's own choice and UNCONFIRMED beyond
 * the observations cited on `AdoptionLayoutService`.
 */
export enum AdoptionLayoutVariant {
  /** `.stats.yml` holds only `configured_endpoints`: the normal path. */
  plain = 'plain',
  /** `.stats.yml` also holds `openapi_spec_hash` and `config_hash`. */
  hashesPresent = 'hashesPresent',
  /** Customer-written `stlc-*` sync workflows sit beside the generated code. */
  partlyMigrated = 'partlyMigrated',
  /** The integrated branch is `main`: the repo was never linked to production. */
  neverLinked = 'neverLinked',
  /** The repo holds a `stainless/workspace.json` of the stlc workspace layout. */
  stlc = 'stlc',
}
