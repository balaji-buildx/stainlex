/**
 * Where a step's operation sits in the raw spec (F48, appendix 2 §J.2).
 *
 * @remarks
 * A `call` step gets it from the `IMethodModel` that `OperationLookupService.requireMethod` found; a `request` step
 * gets it from `OperationMatchService.match`. The executor keeps it for the response-schema check.
 */
export interface IOperationReference {
  /** `IMethodModel.specPointer`: the JSON Pointer of the operation in the raw spec. */
  specPointer: string;
}
