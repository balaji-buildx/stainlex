/**
 * A part of an endpoint that the SDK model cannot describe yet, so no target writer can write it.
 *
 * @remarks
 * Recorded on the method rather than dropped, so a writer refuses the method instead of writing it
 * without that part (P1, D26).
 */
export enum UnmodelledShapeKind {
  /** A request body written as a `$ref` into `components.requestBodies`. */
  requestBodyReference = 'requestBodyReference',
  /** A success response written as a `$ref` into `components.responses`. */
  responseReference = 'responseReference',
  /** A parameter written as a `$ref` into `components.parameters`. */
  parameterReference = 'parameterReference',
  /**
   * A JSON request body that yields no body parameter: an array, a union, a free-form object or a
   * body with no schema. M0 sends a body only as the named fields of an object.
   */
  jsonBodyWithoutFields = 'jsonBodyWithoutFields',
}
