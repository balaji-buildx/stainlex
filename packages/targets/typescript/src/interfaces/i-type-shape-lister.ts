import type { IObjectTypeReference, TypeReference } from '@stainlex/sdk-model';
import type { IUnwritableShape } from '@stainlex/writer-kit';

import type { IComposedTypeSource } from './i-composed-type-source.js';
import type { ITypeScope } from './i-type-scope.js';

/**
 * What listing a namespace's unwritable nested types needs: what an object or a type cannot hold,
 * and the models a type uses.
 *
 * @remarks
 * Passed per call, so the nested-type service does not depend on the lister that uses it.
 */
export interface ITypeShapeLister {
  /**
   * Lists what an object's type would lose: an `x-stainless-empty-object` object, none written
   * before M1b.
   *
   * @param subject - what holds the object, for the descriptions, for example `nested type A.B`.
   * @param reference - the object.
   * @param specPointer - the spec node that locates the findings, or `null`.
   * @returns one shape when the object is an empty object, else none.
   */
  listObjectShapes(
    subject: string,
    reference: Pick<IObjectTypeReference, 'isEmptyObject'>,
    specPointer: string | null,
  ): IUnwritableShape[];
  /**
   * Lists what the types of an object's members cannot hold: its properties' types, then its extra
   * properties' type.
   *
   * @param subject - what holds the object, for the descriptions.
   * @param members - the object, or the model.
   * @param specPointer - the spec node that locates a finding on the extras' type, or `null`.
   * @returns the shapes, property by property.
   */
  listMemberTypeShapes(
    subject: string,
    members: Pick<IComposedTypeSource, 'properties' | 'additionalProperties'>,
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
   * @param scope - where the type is written.
   * @returns the model names, in the order they appear, possibly repeated.
   */
  listModelNames(reference: TypeReference, scope: ITypeScope): string[];
}
