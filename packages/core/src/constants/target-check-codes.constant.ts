import { diagnosticCatalogue } from '@stainlex/diagnostics';

/**
 * The codes the target checks (F35: bootstrap, format, build, lint, test, link and the mock server)
 * raise, which `lint` never reaches.
 *
 * @remarks
 * Read from the catalogue's `owner`, so a code added to F35 is covered with no edit here. A
 * `diagnostics.ignored` entry for one of them is not stale under `lint`: the check that would raise
 * it did not run.
 */
export const targetCheckCodes: readonly string[] = diagnosticCatalogue
  .filter((definition) => definition.owner === 'F35')
  .map((definition) => definition.code);
