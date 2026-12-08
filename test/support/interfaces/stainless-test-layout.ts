/**
 * The layouts `buildStainlessRepository` can build: the five adoption variants of repo adoption
 * §1, and `castiron`, a repository another generator took over (refused, never adopted).
 */
export type StainlessTestLayout =
  'plain' | 'hashesPresent' | 'partlyMigrated' | 'neverLinked' | 'stlc' | 'castiron';
