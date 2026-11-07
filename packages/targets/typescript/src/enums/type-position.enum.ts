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
  /**
   * A field of a declared model used in requests only (OD-58): a model used on both sides is named
   * by its Param form (TS-2), and a `param_model` is not swapped, since the model is written as its
   * spec authors it.
   */
  requestModel = 'requestModel',
}
