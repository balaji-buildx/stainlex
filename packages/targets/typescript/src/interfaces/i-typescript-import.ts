/**
 * One `import … from` or `export … from` statement of a generated TypeScript file.
 *
 * @remarks
 * A re-export is modelled here too, because it has the same parts as an import and the entry-point
 * files consist of nothing else.
 */
export interface ITypeScriptImport {
  /**
   * The module specifier, relative, POSIX-separated and extensionless as Stainless SDKs write it, for
   * example `../core/resource`.
   */
  moduleSpecifier: string;
  /** Named bindings as written inside the braces, for example `APIResource` or `type Account`. */
  namedBindings: readonly string[];
  /** The `* as <name>` binding, or `null` when the statement has named bindings instead. */
  namespaceBinding: string | null;
  /** Whether the whole statement is `import type`. */
  isTypeOnly: boolean;
  /** Whether it is `export … from` rather than `import … from`. */
  isReExport: boolean;
}
