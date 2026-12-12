/**
 * The two Ajv runtime helpers a pre-compiled validator calls (M16 spike 1002, appendix §B.3): Ajv's standalone code
 * `require`s them, and a runtime has no `node_modules` to load them from.
 *
 * @remarks
 * Each prebuilt runtime bundles them and exports them as `ajvRuntimeHelpers`, so a bundle's `monitor-data.mjs` takes
 * them from the runtime: `require("ajv/dist/runtime/<name>").default` in Ajv's output becomes
 * `ajvRuntimeHelpers.<name>`.
 */
export interface IAjvRuntimeHelpers {
  /** `ajv/dist/runtime/ucs2length`: a string's length in Unicode code points, for `minLength` and `maxLength`. */
  readonly ucs2length: (text: string) => number;
  /** `ajv/dist/runtime/equal` (`fast-deep-equal`): deep equality, for `const`, `enum` and `uniqueItems`. */
  readonly equal: (left: unknown, right: unknown) => boolean;
}
