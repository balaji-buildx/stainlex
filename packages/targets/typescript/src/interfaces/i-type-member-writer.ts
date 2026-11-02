import type { IObjectTypeReference, IPropertyModel, TypeReference } from '@stainlex/sdk-model';
import type { IUnwritableShape } from '@stainlex/writer-kit';

import type { ITypeScriptMember } from './i-typescript-member.js';

/**
 * What declaring nested types needs from the type writer: writing a property, listing what an object
 * or a type cannot hold, and listing the models a type uses.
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
   * Lists what an object's type would lose: composed models, parts no object can merge, extra
   * properties beside named ones (always, for an interface), and an `x-stainless-empty-object`
   * object, none written before M1b.
   *
   * @param subject - what holds the object, for the descriptions, for example `nested type A.B`.
   * @param reference - the object's parts.
   * @param isInterface - whether it is declared as an interface, which cannot hold extra properties.
   * @param specPointer - the spec node that locates the findings, or `null`.
   * @returns one shape per part it would lose, in that order.
   */
  listObjectShapes(
    subject: string,
    reference: Pick<
      IObjectTypeReference,
      'composedModels' | 'unmergedTypes' | 'additionalProperties' | 'properties' | 'isEmptyObject'
    >,
    isInterface: boolean,
    specPointer: string | null,
  ): IUnwritableShape[];
  /**
   * Lists what a type written in place, as `renderType` writes it, cannot hold: a union, and an
   * inline object's lost parts, at every depth. A named nested object is declared, and listed, by
   * its namespace instead.
   *
   * @param reference - the type.
   * @param subject - what has the type, for the descriptions, for example `model Account`.
   * @param specPointer - the spec node that locates the findings, or `null`.
   * @returns the shapes, in the order the type is written.
   */
  listTypeShapes(
    reference: TypeReference,
    subject: string,
    specPointer: string | null,
  ): IUnwritableShape[];
  /**
   * Lists the declared models a type uses.
   *
   * @param reference - the type.
   * @returns the model names, in order, possibly repeated.
   */
  listModelNames(reference: TypeReference): string[];
}
