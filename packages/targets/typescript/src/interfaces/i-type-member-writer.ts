import type { IPropertyModel, TypeReference } from '@stainlex/sdk-model';

import type { ITypeScriptMember } from './i-typescript-member.js';

/**
 * What declaring nested types needs from the type writer: writing a property and listing the
 * models a type uses.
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
   * Lists the declared models a type uses.
   *
   * @param reference - the type.
   * @returns the model names, in order, possibly repeated.
   */
  listModelNames(reference: TypeReference): string[];
}
