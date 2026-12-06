/**
 * The part of an installed package's `package.json` the TypeScript parity writer check reads: its
 * `typesVersions`, which TypeScript's `node` module resolution applies to a subpath import
 * (`@modelcontextprotocol/sdk/types.js`) found by a `node_modules` lookup.
 */
export interface ITypesVersionsManifest {
  /**
   * Each TypeScript version range and its path patterns, each pattern to its targets relative to the
   * package; absent when the package declares none.
   */
  typesVersions?: Record<string, Record<string, string[]>>;
}
