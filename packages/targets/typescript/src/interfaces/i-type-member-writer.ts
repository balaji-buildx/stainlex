import type { IObjectTypeReference, IPropertyModel, TypeReference } from '@stainlex/sdk-model';

import type { ITypeScriptMember } from './i-typescript-member.js';

/**
 * What declaring nested types needs from the type writer: writing a property, checking an object
 * an interface must hold, and listing the models a type uses.
 *
 * @remarks
 * Passed per call, so the nested-type service does not depend on the type writer that uses it.
 */
export interface ITypeMemberWriter {
  /**
   * Writes one property as an interface member, documented by its description.
   *
   * @param property - the property.
   * @returns the member.
   */
  buildPropertyMember(property: IPropertyModel): ITypeScriptMember;
  /**
   * Refuses an object whose type would lose part of it: composed models, parts no object can
   * merge, or extra properties beside named ones (always, for an interface); and an
   * `x-stainless-empty-object` object, not written before F19 (M1b).
   *
   * @param subject - what is being written, for the refusal.
   * @param reference - the object, or a declared model, which has the same fields.
   * @param isInterface - whether it is written as an interface, which cannot be a map.
   */
  assertObjectWritable(
    subject: string,
    reference: Pick<
      IObjectTypeReference,
      'composedModels' | 'unmergedTypes' | 'additionalProperties' | 'properties' | 'isEmptyObject'
    >,
    isInterface: boolean,
  ): void;
  /**
   * Lists the declared models a type uses.
   *
   * @param reference - the type.
   * @returns the model names, in order, possibly repeated.
   */
  listModelNames(reference: TypeReference): string[];
}
