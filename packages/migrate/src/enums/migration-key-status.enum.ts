/**
 * What `stainlex migrate` says about one config key or spec extension: the statuses of the key map
 * (`wiki/04-migration/key-mapping.md`), plus the two a build can reach before a key is built.
 */
export enum MigrationKeyStatus {
  /** Read with the same meaning as in Stainless, and built today. */
  honoured = 'honoured',
  /** Built today, tied to a hosted Stainless service, so read with a documented local meaning (D7). */
  honouredLocal = 'honouredLocal',
  /** Read as a different key, which `stainlex migrate` offers to rewrite. */
  renamed = 'renamed',
  /**
   * Parsed but not honourable: always an Error naming the key. The key map records no key in this
   * state yet, so classification never returns it; it exists so a future finding can be recorded.
   */
  unsupported = 'unsupported',
  /** Appears in no documented Stainless source (`Config/UndocumentedKey`). */
  undocumented = 'undocumented',
  /** Documented, but the feature that owns it has not shipped (`Config/NotYetHonoured`). */
  notYetHonoured = 'notYetHonoured',
}
