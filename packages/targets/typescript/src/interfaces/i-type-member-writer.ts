import type { IPropertyModel } from '@stainlex/sdk-model';

import type { IComposedTypeSource } from './i-composed-type-source.js';
import type { ITypeScope } from './i-type-scope.js';
import type { ITypeScriptMember } from './i-typescript-member.js';

/**
 * What declaring nested types needs from the type writer: writing a property or a composition.
 *
 * @remarks
 * Passed per call, so the nested-type service does not depend on the type writer that uses it.
 */
export interface ITypeMemberWriter {
  /**
   * Writes one property as an interface member, documented by its description.
   *
   * @param property - the property.
   * @param scope - where the property is written.
   * @returns the member.
   */
  buildPropertyMember(property: IPropertyModel, scope: ITypeScope): ITypeScriptMember;
  /**
   * Writes the members of an interface or an object type: one per property in spec order, then the
   * index signature when the object has extra properties.
   *
   * @param source - the object, its model, or its params type.
   * @param scope - where the object is written.
   * @returns the members.
   */
  buildMembers(source: IComposedTypeSource, scope: ITypeScope): ITypeScriptMember[];
  /**
   * Writes a composition as the right-hand side of a type alias: the intersection of the composed
   * models, the object of its own properties over several lines with each one's doc comment, and
   * the parts no object can merge.
   *
   * @param source - the composed type.
   * @param scope - where the composition is written.
   * @returns the type expression, for example `Base & {\n  id: string;\n}`.
   */
  renderComposedObject(source: IComposedTypeSource, scope: ITypeScope): string;
}
