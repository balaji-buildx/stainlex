/**
 * Which top-level TypeScript construct an `ITypeScriptDeclaration` renders as.
 *
 * @remarks
 * The kinds are exactly the constructs a Stainless-shaped SDK file declares: model and params
 * interfaces, the client and resource classes, the `declare namespace` that re-exports a resource's
 * types, the `namespace` that holds a type's nested types, the `environments` constant with its
 * key type, and the assignment that sets a sub-resource class on its parent class
 * (`Accounts.Cards = CardsAPI.Cards;`).
 */
export enum TypeScriptDeclarationKind {
  /** `interface Name extends Heritage { members }`. */
  interface = 'interface',
  /** `class Name extends Heritage { members }`. */
  class = 'class',
  /** `declare namespace Name { members }`. */
  namespace = 'namespace',
  /** `namespace Name { members }`: the nested types of the type `Name` (F7). */
  typeNamespace = 'typeNamespace',
  /** `type Name = initializer;`. */
  typeAlias = 'typeAlias',
  /** `const Name = initializer;`. */
  constant = 'constant',
  /** `Name = initializer;`: a statement that sets an existing binding, never exported. */
  assignment = 'assignment',
}
