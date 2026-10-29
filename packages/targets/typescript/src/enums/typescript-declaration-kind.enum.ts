/**
 * Which top-level TypeScript construct an `ITypeScriptDeclaration` renders as.
 *
 * @remarks
 * The kinds are exactly the constructs a Stainless-shaped SDK file declares: model and params
 * interfaces, the client and resource classes, the `declare namespace` that re-exports a resource's
 * types, and the `environments` constant with its key type.
 */
export enum TypeScriptDeclarationKind {
  /** `interface Name extends Heritage { members }`. */
  interface = 'interface',
  /** `class Name extends Heritage { members }`. */
  class = 'class',
  /** `declare namespace Name { members }`. */
  namespace = 'namespace',
  /** `type Name = initializer;`. */
  typeAlias = 'typeAlias',
  /** `const Name = initializer;`. */
  constant = 'constant',
}
