/**
 * What one public symbol of an SDK is, in words every target's surface reader can map onto (design
 * §3.1.1).
 *
 * @remarks
 * The kinds are neutral on purpose: a Go struct and a Python class are both a `class`; a Go struct
 * field, a Pydantic field and a TypeScript property are all a `property`; a Python module is a
 * `namespace`. A nuance only one language has is carried by the symbol's other fields, never by a
 * kind of its own.
 */
export enum SurfaceSymbolKind {
  /** A class, a Go struct, or a Python class, Pydantic model or TypedDict. */
  class = 'class',
  /** A TypeScript or Go interface: a type that only declares members. */
  interface = 'interface',
  /** A named alias of another type (`type Role = 'user' | 'assistant'`). */
  typeAlias = 'typeAlias',
  /** An enum, or a closed set of literal members. */
  enum = 'enum',
  /** A free function, called without an instance. */
  function = 'function',
  /** A function called on an instance or a resource (`Client.messages.create`), a constructor included. */
  method = 'method',
  /** A member read off an instance (`Message#role`): a property, a field or an attribute. */
  property = 'property',
  /** A named value that never changes, such as a Go `const`. */
  constant = 'constant',
  /** A named exported value that is not a constant. */
  variable = 'variable',
  /** A container of other public names: a TypeScript namespace or a Python module. */
  namespace = 'namespace',
}
