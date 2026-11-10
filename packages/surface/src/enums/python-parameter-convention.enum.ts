/**
 * How a Python caller may pass one parameter of a signature, as the signature's type text writes it
 * (design §3.1.3). The neutral {@link ParameterPassing} cannot tell a parameter that takes a position
 * and a keyword from one that takes a keyword only, and the two are told apart only by the `*` marker.
 */
export enum PythonParameterConvention {
  /** Before a `/` marker: by position only, so its name is not surface. */
  positionalOnly = 'positionalOnly',
  /** Neither before `/` nor after `*`: by position or by keyword, so both its place and name are surface. */
  standard = 'standard',
  /** After a `*` marker or `*args`: by keyword only, so its name is surface and its place is not. */
  keywordOnly = 'keywordOnly',
  /** `*args`: the extra positional arguments. */
  variadicPositional = 'variadicPositional',
  /** `**kwargs`: the extra keyword arguments. */
  variadicKeyword = 'variadicKeyword',
}
