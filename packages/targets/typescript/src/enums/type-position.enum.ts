/**
 * Where a type is written: what a caller sends, or what the API returns.
 *
 * @remarks
 * A model with a `param_model` is written as that params model in a request position and unchanged
 * in a response position (F7, F21). Every request position of a method is one: its params fields,
 * its body, the nested types of both, its composed parts, its positional parameters and the values
 * its generated tests send.
 */
export enum TypePosition {
  /** A type a caller sends: a parameter, a body, or a test value. */
  request = 'request',
  /** A type the API returns, and the declaration of a model as the spec authors it. */
  response = 'response',
}
