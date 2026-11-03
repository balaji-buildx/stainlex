import {
  type IModelDefinition,
  type IObjectTypeReference,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { IComposedConflictScope } from '../interfaces/i-composed-conflict-scope.js';
import type { IComposedPart } from '../interfaces/i-composed-part.js';
import type { IComposedPropertyDeclaration } from '../interfaces/i-composed-property-declaration.js';
import type { ITypeRenderer } from '../interfaces/i-type-renderer.js';

/** The part of an object type or a declared model that composition is read from. */
type ComposedSource = Pick<IObjectTypeReference, 'properties' | 'composedModels' | 'unmergedTypes'>;

/**
 * Writes `allOf` compositions and intersections as TypeScript (F7, F21), and lists the one
 * composition it cannot write: a property two parts declare with different types.
 *
 * @remarks
 * A declared model whose composed models are all declared as interfaces writes
 * `export interface Account extends Base { id: string }`. UNCONFIRMED (D38): this is the `extends`
 * form the plan pins for an interface model; where it does not apply, the `&` form is the fallback
 * this writer uses. A composed alias or union model, an inline object, a response type and a nested
 * type write `Base & Audit & { … }`. A part no object can merge (`unmergedTypes`) joins as
 * `& (U)`.
 *
 * Every method is pure: it reads what it is given and keeps no state.
 */
export class ComposedTypeService {
  /**
   * Lists the declared models that are written as interfaces, which an interface can extend: no
   * alias, no non-object schema, no part no object can merge, and every model they compose is one
   * too.
   *
   * @param models - every declared model of the SDK model.
   * @returns the names of the interface-declared models.
   */
  listInterfaceModelNames(models: readonly IModelDefinition[]): ReadonlySet<string> {
    const definitions = new Map(models.map((definition) => [definition.name, definition]));
    const isInterface = (name: string, visiting: ReadonlySet<string>): boolean => {
      const definition = definitions.get(name);
      return (
        definition !== undefined &&
        !visiting.has(name) &&
        definition.aliasOf === null &&
        definition.nonObjectType === null &&
        definition.unmergedTypes.length === 0 &&
        definition.composedModels.every((composed) =>
          isInterface(composed.name, new Set([...visiting, name])),
        )
      );
    };
    return new Set(models.map(({ name }) => name).filter((name) => isInterface(name, new Set())));
  }

  /**
   * Names what an interface extends when a composition can be written as `interface X extends A, B`.
   *
   * @param source - the composed type.
   * @param interfaceModelNames - the models written as interfaces, from `listInterfaceModelNames`.
   * @returns the models, comma separated, or `null` when the type composes none or any part cannot
   *   be extended (a part no object can merge, a composed alias or union model).
   */
  buildHeritage(
    source: Pick<ComposedSource, 'composedModels' | 'unmergedTypes'>,
    interfaceModelNames: ReadonlySet<string>,
  ): string | null {
    const { composedModels, unmergedTypes } = source;
    const isExtendable =
      composedModels.length > 0 &&
      unmergedTypes.length === 0 &&
      composedModels.every(({ name }) => interfaceModelNames.has(name));
    return isExtendable ? composedModels.map(({ name }) => name).join(', ') : null;
  }

  /**
   * Writes a composition as an intersection: the composed models, then the object of its own
   * properties, then each part no object can merge in parentheses, as `A & B & { … } & (C | D)`.
   *
   * @param source - the composed type.
   * @param body - the object of the type's own properties, for example `{ id: string; }`. Left out
   *   when the type has no property of its own beside other parts.
   * @param renderer - writes each part no object can merge; a union is written through
   *   `LiteralTypeService.renderUnion`, as every union is.
   * @returns the type expression; `body` alone when nothing is composed.
   */
  renderComposed(source: ComposedSource, body: string, renderer: ITypeRenderer): string {
    const { properties, composedModels, unmergedTypes } = source;
    const hasOtherParts = composedModels.length > 0 || unmergedTypes.length > 0;
    return [
      ...composedModels.map(({ name }) => name),
      ...(properties.length > 0 || !hasOtherParts ? [body] : []),
      ...unmergedTypes.map((type) => `(${renderer.renderType(type)})`),
    ].join(' & ');
  }

  /**
   * Lists the properties two parts of a composition declare with different types, in an object and
   * in every inline object it holds: no single type can be written for them without choosing one
   * silently.
   *
   * @param subject - what the object is, for example `model Account`.
   * @param root - the composed object or model.
   * @param scope - the declared models, and the writer that spells a property's type.
   * @param specPointer - the spec node that locates a finding, or `null`.
   * @returns one shape per such property.
   */
  listConflictShapes(
    subject: string,
    root: ComposedSource,
    scope: IComposedConflictScope,
    specPointer: string | null,
  ): IUnwritableShape[] {
    const { definitions, renderer } = scope;
    const declarations = [
      ...root.composedModels.flatMap(({ name }) =>
        this.listModelParts(name, definitions, new Set()),
      ),
      { label: 'its own properties', properties: root.properties },
    ].flatMap(({ label, properties }) =>
      properties.map((property): IComposedPropertyDeclaration => ({
        wireName: property.wireName,
        label,
        typeText: renderer.renderType(property.type),
      })),
    );
    const conflicts = [...new Set(declarations.map(({ wireName }) => wireName))].flatMap(
      (wireName) => {
        const declared = declarations.filter((declaration) => declaration.wireName === wireName);
        const labels = [...new Set(declared.map(({ label }) => label))];
        return new Set(declared.map(({ typeText }) => typeText)).size > 1
          ? [
              toUnwritableShape(
                UnwritableShapeKind.intersection,
                specPointer,
                `${subject}: property ${wireName} is declared with different types by ${labels.join(', ')}`,
              ),
            ]
          : [];
      },
    );
    const inner = [...root.properties.map(({ type }) => type), ...root.unmergedTypes].flatMap(
      (type) => this.listTypeConflictShapes(subject, type, scope, specPointer),
    );
    return [...conflicts, ...inner];
  }

  /**
   * Lists the conflicts of the inline objects a type holds, through arrays and union variants.
   *
   * @param subject - what holds the type, for example `the response of method accounts.list`.
   * @param type - the type to search.
   * @param scope - the declared models, and the writer that spells a property's type.
   * @param specPointer - the spec node that locates a finding, or `null`.
   * @returns one shape per conflicting property.
   */
  listTypeConflictShapes(
    subject: string,
    type: TypeReference,
    scope: IComposedConflictScope,
    specPointer: string | null,
  ): IUnwritableShape[] {
    if (type.kind === TypeReferenceKind.array) {
      return this.listTypeConflictShapes(subject, type.items, scope, specPointer);
    }
    if (type.kind === TypeReferenceKind.union) {
      return type.variants.flatMap((variant) =>
        this.listTypeConflictShapes(subject, variant.type, scope, specPointer),
      );
    }
    return type.kind === TypeReferenceKind.object
      ? this.listConflictShapes(`${subject}, an inline object`, type, scope, specPointer)
      : [];
  }

  /**
   * Lists the parts a declared model is made of: the parts of the models it composes, then its own
   * properties. An alias is its target; a model met twice, or on a cycle, counts once.
   */
  private listModelParts(
    name: string,
    definitions: ReadonlyMap<string, IModelDefinition>,
    visited: Set<string>,
  ): IComposedPart[] {
    const definition = definitions.get(name);
    if (definition === undefined || visited.has(name)) {
      return [];
    }
    visited.add(name);
    if (definition.aliasOf !== null) {
      return this.listModelParts(definition.aliasOf, definitions, visited);
    }
    return [
      ...definition.composedModels.flatMap((composed) =>
        this.listModelParts(composed.name, definitions, visited),
      ),
      { label: name, properties: definition.properties },
    ];
  }
}
