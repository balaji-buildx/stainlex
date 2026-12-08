/** A condition that names a file and the declarations a type-checker reads for it. */
export interface ISdkTypedExportTarget {
  /** The declarations: `./dist/index.d.ts` for `.`'s `require` condition. */
  types: string;
  /** The file Node loads. */
  default: string;
}

/**
 * The conditions of one `exports` key in a generated SDK's `package.json`, in the shapes AN writes
 * (AN-M2c 6). Each key uses one of three shapes, its fields written in the order given below.
 *
 * @remarks
 * - `.`: a nested `require` ({@link ISdkTypedExportTarget}), then top-level `types` and `default`
 *   for every other resolver. There is no `import` condition.
 * - a root module or a directory wildcard without an extension: `import` (`.mjs`), then `require`
 *   (`.js`).
 * - a subpath that names its extension, such as `./client.js` or `./core/*.mjs`: `default` alone.
 */
export interface ISdkExportConditions {
  /** `.`'s CommonJS entry and its declarations. */
  require?: ISdkTypedExportTarget | string;
  /** The ES module file. */
  import?: string;
  /** `.`'s ES module declarations. */
  types?: string;
  /** The file every resolver loads. */
  default?: string;
}
