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
  /**
   * A parameter, request body or success response written as a `$ref` the SDK model cannot follow:
   * to a node outside its `components` section (`#/components/schemas/X` as a parameter, or
   * `#/paths/…`), a dangling one, or a loop.
   */
  unresolvedReference = 'unresolvedReference',
}
