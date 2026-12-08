/**
 * How a caller passes one argument (design §3.1.1). It decides whether a parameter's name is part of
 * the surface: renaming a `keyword` parameter breaks callers, renaming a `positional` one does not.
 */
export enum ParameterPassing {
  /** By position only, as every TypeScript and Go parameter is. */
  positional = 'positional',
  /** By name, as a Python keyword or keyword-only parameter is. */
  keyword = 'keyword',
  /** Any number of trailing arguments (`...items`, `*args`, `**kwargs`, Go's `...T`). */
  rest = 'rest',
}
