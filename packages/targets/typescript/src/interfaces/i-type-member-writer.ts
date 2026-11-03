import type { IPropertyModel, TypeReference } from '@stainlex/sdk-model';

import type { IComposedTypeSource } from './i-composed-type-source.js';
import type { ITypeScriptMember } from './i-typescript-member.js';

/**
 * What declaring nested types needs from the type writer: writing a property or a composition and
 * listing the models a type uses.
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
   * Writes a composition as the right-hand side of a type alias: the intersection of the composed
   * models, the object of its own properties over several lines with each one's doc comment, and
   * the parts no object can merge.
   *
   * @param source - the composed type.
   * @returns the type expression, for example `Base & {\n  id: string;\n}`.
   */
  renderComposedObject(source: IComposedTypeSource): string;
  /**
   * Lists the declared models a type uses.
   *
   * @param reference - the type.
   * @returns the model names, in order, possibly repeated.
   */
  listModelNames(reference: TypeReference): string[];
}
