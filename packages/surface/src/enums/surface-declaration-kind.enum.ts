/**
 * What a declaration behind a public export is. A merged declaration (a class and a namespace of the
 * same name, as a Stainless resource ships) has more than one kind.
 */
export enum SurfaceDeclarationKind {
  class = 'class',
  interface = 'interface',
  typeAlias = 'typeAlias',
  enum = 'enum',
  function = 'function',
  variable = 'variable',
  namespace = 'namespace',
}
