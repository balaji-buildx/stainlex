import type { TypeReference } from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { IComposedPart } from '../interfaces/i-composed-part.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { IIndexConflictScope } from '../interfaces/i-index-conflict-scope.js';
import type { IIndexMemberSource } from '../interfaces/i-index-member-source.js';
import type { ITypeRenderer } from '../interfaces/i-type-renderer.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';

/**
 * Writes the index signature of an object whose `properties` sit beside `additionalProperties`
 * (F7, D41): `{ source?: string; [k: string]: string | undefined }`, and lists the compositions
 * whose index signatures no widening can satisfy.
 *
 * @remarks
 * Under `strict`, TypeScript requires every property, own or inherited, to be assignable to the
 * index signature (TS2411), and an `interface` to declare an index no wider than any base's
 * (TS2430). The signature is therefore the extras' type widened to cover every property of every
 * part of the object: `T | <each property type T does not already cover>`, plus `| undefined` when
 * a property is optional and `| null` when a property or the extras' type is nullable. `unknown`
 * covers all, so it stands alone. A composed object widens over its composed models' properties
 * too, and keeps its declared extras type. `undefined` is always a member when a property is
 * optional, so the declarations compile for a consumer with plain `strict` (no
 * `exactOptionalPropertyTypes`, `skipLibCheck` off) as well as under the SDK's own flags; a child
 * that then cannot fit a composed model's index is listed.
 *
 * Confirmed from the reference SDK (T25): `additionalProperties: true` beside properties is
 * `[k: string]: unknown`. UNCONFIRMED (D38, Q32): the widening of a typed index that a property
 * breaks was never observed in a Stainless SDK; it is this writer's choice, the narrowest
 * signature that compiles.
 *
 * When no signature can compile, the composition is listed, not written, as an `indexSignatureConflict`
 * (owner F21, M2): a composed model's own index that a property of the object does not fit (an
 * `allOf` of a base with string extras and an integer property), the object's widened signature
 * wider than a composed model's, and extras beside a part no object can merge, whose properties
 * are not known here. Member types are compared as written, so an enum literal against `string` is
 * listed although TypeScript would accept it.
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
   * @param extras - the type of the object's extra properties.
   * @param scope - where the object is written; the extras' type is written in it.
   * @param parts - the object's parts, composed models first and its own properties last
   *   (`ComposedTypeService.listPartMembers`); the signature covers every property of every part.
   * @param renderer - writes the types.
   * @returns the signature as an undocumented member.
   */
  buildIndexSignature(
    extras: TypeReference,
    scope: ITypeScope,
    parts: readonly IComposedPart[],
    renderer: ITypeRenderer,
  ): ITypeScriptMember {
    const members = this.describeMembers(this.listWidenedSources(extras, scope, parts), renderer);
    return { docComment: null, code: `[k: string]: ${members.join(' | ')};` };
  }

  /**
   * Lists what a composition's index signatures cannot satisfy.
   *
   * @param scope - the composition, its parts and where it is found.
   * @param renderer - writes the types.
   * @returns one `indexSignatureConflict` shape per property or signature that does not fit an index a
   *   composed model declares, or one for extras beside a part no object can merge.
   */
  listConflictShapes(scope: IIndexConflictScope, renderer: ITypeRenderer): IUnwritableShape[] {
    const { subject, source, parts, specPointer } = scope;
    const { additionalProperties, unmergedTypes } = source;
    const toShape = (reason: string): IUnwritableShape =>
      toUnwritableShape(
        UnwritableShapeKind.indexSignatureConflict,
        specPointer,
        `${subject}: ${reason}`,
      );
    if (additionalProperties !== null && unmergedTypes.length > 0) {
      return [toShape('extra properties beside an allOf part no object can merge')];
    }
    const own = parts.slice(-1)[0];
    const checks =
      additionalProperties === null || own === undefined
        ? parts.flatMap(({ properties, typeScope }) =>
            properties.map((property) => ({
              reason: `property ${property.wireName}`,
              members: this.describeMembers(
                [{ type: property.type, typeScope, isOptional: !property.isRequired }],
                renderer,
              ),
            })),
          )
        : [
            {
              reason: 'its extra properties',
              members: this.describeMembers(
                this.listWidenedSources(additionalProperties, own.typeScope, parts),
                renderer,
              ),
            },
          ];
    return parts.slice(0, -1).flatMap(({ label, additionalProperties: index, typeScope }) => {
      if (index === null) {
        return [];
      }
      const indexMembers = this.describeMembers(
        [{ type: index, typeScope, isOptional: false }],
        renderer,
      );
      return checks
        .filter(({ members }) => !this.covers(indexMembers, members))
        .map(({ reason, members }) =>
          toShape(
            `${reason} (${members.join(' | ')}) does not fit the index signature [k: string]: ${indexMembers.join(' | ')} declared by ${label}`,
          ),
        );
    });
  }

  /**
   * Lists the types a signature must cover: the extras' type, then every property of every part.
   */
  private listWidenedSources(
    extras: TypeReference,
    scope: ITypeScope,
    parts: readonly IComposedPart[],
  ): IIndexMemberSource[] {
    return [
      { type: extras, typeScope: scope, isOptional: false },
      ...parts.flatMap(({ properties, typeScope }) =>
        properties.map((property) => ({
          type: property.type,
          typeScope,
          isOptional: !property.isRequired,
        })),
      ),
    ];
  }

  /**
   * Writes the distinct types some sources have, as the members of one union: the types, then
   * `null` when a source is nullable, then `undefined` when one is optional. `unknown` stands alone.
   */
  private describeMembers(
    sources: readonly IIndexMemberSource[],
    renderer: ITypeRenderer,
  ): string[] {
    const types = new Set(
      sources.map(({ type, typeScope }) =>
        renderer.renderType({ ...type, isNullable: false }, typeScope),
      ),
    );
    if (types.has('unknown')) {
      return ['unknown'];
    }
    return [
      ...types,
      ...(sources.some(({ type }) => type.isNullable) ? ['null'] : []),
      ...(sources.some(({ isOptional }) => isOptional) ? ['undefined'] : []),
    ];
  }

  /** Whether every member of one union is a member of another, `unknown` covering all. */
  private covers(indexMembers: readonly string[], members: readonly string[]): boolean {
    return (
      indexMembers.includes('unknown') || members.every((member) => indexMembers.includes(member))
    );
  }
}
