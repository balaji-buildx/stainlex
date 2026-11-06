/**
 * A part of an endpoint that the SDK model cannot describe yet, so no target writer can write it.
 *
 * @remarks
 * Recorded on the method rather than dropped, so a writer refuses the method instead of writing it
 * without that part (P1, D26).
 */
export enum UnmodelledShapeKind {
  /**
   * A JSON request body that yields no body parameter: a body with no schema, an object with
   * properties or composed models beside `additionalProperties` (ruling R34), an object with no
   * property, or an `x-stainless-empty-object` body. A body whose fields cannot be named one by one
   * (not an object, a map, or one with a part no object can merge) is one parameter instead
   * (`IMethodModel.bodyParameterName`).
   */
  jsonBodyWithoutFields = 'jsonBodyWithoutFields',
}
