/**
 * The two Ajv runtime helpers a pre-compiled validator calls (M16 spike 1002, appendix §B.3): Ajv's standalone code
 * `require`s them, and a runtime has no `node_modules` to load them from.
 *
 * @remarks
 * Each runtime entry bundles them (`@stainlex/monitor-runners`' `ajvRuntimeHelpers`) and passes them in: a bundle's `monitor-data.mjs` exports the
 * factory `createPrecompiledValidators(helpers)` (task 1011), in whose Ajv code
 * `require("ajv/dist/runtime/<name>").default` becomes `helpers.<name>`, and the entry calls it with this object. The
 * runtime exports only its handler, so the data module never imports the runtime back.
 */
export interface IAjvRuntimeHelpers {
  /** `ajv/dist/runtime/ucs2length`: a string's length in Unicode code points, for `minLength` and `maxLength`. */
  readonly ucs2length: (text: string) => number;
  /** `ajv/dist/runtime/equal` (`fast-deep-equal`): deep equality, for `const`, `enum` and `uniqueItems`. */
  readonly equal: (left: unknown, right: unknown) => boolean;
}
