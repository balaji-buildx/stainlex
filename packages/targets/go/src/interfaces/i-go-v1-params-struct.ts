import type { IParameterModel, IPropertyModel } from '@stainlex/sdk-model';

/**
 * One v1 params struct to write: a method's `<Resource><Method>Params`, or a declared object model's
 * params form, `<Model>Param`.
 */
export interface IGoV1ParamsStruct {
  /** The struct's name, for example `CardNewParams` or `AddressParam`. */
  typeName: string;
  /** Its doc comment's text, or `null`. */
  description: string | null;
  /**
   * The name its inline enums are named under: the struct's own for a method's params, the model's
   * for a params form (`KYBWorkflow` beside `KYBParam`, L:accountholder.go:701,840@008aeaf).
   */
  enumOwnerName: string;
  /** Whether it declares its inline enums; a params form beside a response struct shares that struct's. */
  declaresInlineEnums: boolean;
  /** Its fields: a method's body fields or a model's properties. */
  fields: ReadonlyArray<IParameterModel | IPropertyModel>;
}
