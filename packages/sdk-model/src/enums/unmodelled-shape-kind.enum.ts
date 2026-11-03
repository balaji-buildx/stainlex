/**
 * A part of an endpoint that the SDK model cannot describe yet, so no target writer can write it.
 *
 * @remarks
 * Recorded on the method rather than dropped, so a writer refuses the method instead of writing it
 * without that part (P1, D26).
 */
export enum UnmodelledShapeKind {
  /**
   * A JSON request body that yields no body parameter: an object whose fields cannot all be named
   * (free-form, or with a part no object can merge, such as a union beside its properties), or a
   * body with no schema. A body that is not an object is one parameter instead
   * (`IMethodModel.bodyParameterName`).
   */
  jsonBodyWithoutFields = 'jsonBodyWithoutFields',
}
