import type { IPropertyModel, TypeReference } from '@stainlex/sdk-model';

import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { ITypeRenderer } from '../interfaces/i-type-renderer.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';

/**
 * Writes the index signature of an object whose `properties` sit beside `additionalProperties`
 * (F7, D41): `{ source?: string; [k: string]: string | undefined }`.
 *
 * @remarks
 * Under `strict`, TypeScript requires every property to be assignable to the index signature
 * (TS2411), so `source?: string` beside `[k: string]: string` does not compile. The signature is
 * therefore the extras' type widened to cover every property:
 * `T | <each property type T does not already cover>`, plus `| undefined` when a property is
 * optional and `| null` when a property or the extras' type is nullable. `unknown` covers all.
 *
 * Confirmed from the reference SDK (T25): `additionalProperties: true` beside properties is
 * `[k: string]: unknown`. UNCONFIRMED (D38): the widening of a typed index that a property breaks
 * was never observed in a Stainless SDK; it is this writer's choice, the narrowest signature that
 * compiles, and a ruling to confirm. Also UNCONFIRMED: an object that composes models, or holds a
 * part no object can merge, writes `unknown`, because the properties it inherits are not listed
 * here and would break any narrower index.
 *
 * A pure map (no properties, nothing composed) is not an index signature but `Record<string, T>`,
 * written in place by the type writer; a declared pure-map model is the one exception, an interface
 * of only the signature.
 *
 * Every method is pure: it reads what it is given and keeps no state.
 */
export class IndexSignatureService {
  /**
   * Whether an object is a pure map: extras only, no properties and nothing composed.
   *
   * @param source - the object.
   * @returns `true` for a map, written `Record<string, T>` in place.
   */
  isMap(source: IComposedTypeSource): boolean {
    return (
      source.additionalProperties !== null &&
      source.properties.length === 0 &&
      source.composedModels.length === 0 &&
      source.unmergedTypes.length === 0
    );
  }

  /**
   * Builds the index signature of an object that has extra properties.
   *
   * @param source - the object, its model, or its params type.
   * @param scope - where the object is written; each property type is written in it.
   * @param renderer - writes the types.
   * @returns the signature as an undocumented member, or `null` when the object has no extras
   *   (`additionalProperties: false` or absent).
   */
  buildIndexSignature(
    source: IComposedTypeSource,
    scope: ITypeScope,
    renderer: ITypeRenderer,
  ): ITypeScriptMember | null {
    const { additionalProperties, properties, composedModels, unmergedTypes } = source;
    if (additionalProperties === null) {
      return null;
    }
    const isComposed = composedModels.length > 0 || unmergedTypes.length > 0;
    const widened = isComposed
      ? 'unknown'
      : this.widenOverProperties(additionalProperties, properties, scope, renderer);
    return { docComment: null, code: `[k: string]: ${widened};` };
  }

  /**
   * Widens the extras' type to cover every property: the distinct types written, then `null` when
   * the extras or a property is nullable, then `undefined` when a property is optional. `unknown`
   * covers all of them, so it stands alone.
   *
   * @param additionalProperties - the extras' type.
   * @param properties - the object's own properties.
   * @param scope - where the object is written.
   * @param renderer - writes the types.
   * @returns the signature's type, for example `string | number | undefined`.
   */
  private widenOverProperties(
    additionalProperties: TypeReference,
    properties: readonly IPropertyModel[],
    scope: ITypeScope,
    renderer: ITypeRenderer,
  ): string {
    const types = [additionalProperties, ...properties.map(({ type }) => type)];
    const coveredTypes = [
      ...new Set(types.map((type) => renderer.renderType({ ...type, isNullable: false }, scope))),
    ];
    if (coveredTypes.includes('unknown')) {
      return 'unknown';
    }
    return [
      ...coveredTypes,
      ...(types.some(({ isNullable }) => isNullable) ? ['null'] : []),
      ...(properties.some(({ isRequired }) => !isRequired) ? ['undefined'] : []),
    ].join(' | ');
  }
}
