import { type IModelDefinition, type TypeReference, TypeReferenceKind } from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { IComposedConflictScope } from '../interfaces/i-composed-conflict-scope.js';
import type { IComposedPart } from '../interfaces/i-composed-part.js';
import type { IComposedPropertyDeclaration } from '../interfaces/i-composed-property-declaration.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { ITypeRenderer } from '../interfaces/i-type-renderer.js';

/**
 * Writes `allOf` compositions and intersections as TypeScript (F7, F21), and lists the one
 * composition it cannot write: a property two parts declare with different types.
 *
 * @remarks
 * A declared model whose composed models are all declared as interfaces, and whose parts agree on
 * every property's optionality, writes `export interface Account extends Base { id: string }`: TypeScript
 * rejects an `extends` whose property is optional where a base requires it. Everything else writes
 * the intersection `Base & Audit & { … }`, which is what `allOf` means: a composed alias or union
 * model, parts that disagree on optionality, an inline object, a response type and a nested type.
 * UNCONFIRMED (D38): the `&` fallback is this writer's choice; the observed Stainless SDKs show
 * `extends` for an interface model only. A part no object can merge (`unmergedTypes`) joins as
 * `& (U)`.
 *
 * Every method is pure: it reads what it is given and keeps no state.
 */
export class ComposedTypeService {
  /**
   * Names what an interface extends when a composition can be written as `interface X extends A, B`:
   * it composes models, every one of them is declared as an interface, no part is one no object can
   * merge, and the parts agree on the optionality of every property.
   *
   * @param source - the composed type.
   * @param models - every declared model of the SDK model.
   * @returns the models, comma separated, or `null` when the type is written as an intersection.
   */
  buildHeritage(source: IComposedTypeSource, models: readonly IModelDefinition[]): string | null {
    if (source.composedModels.length === 0) {
      return null;
    }
    const definitions = new Map(models.map((definition) => [definition.name, definition]));
    return this.canExtend(source, definitions, new Set())
      ? source.composedModels.map(({ name }) => name).join(', ')
      : null;
  }

  /**
   * Whether any property of the declared models a type composes is required, so a params object
   * that composes them cannot be left out.
   *
   * @param source - the composed type, whose own properties are not read.
   * @param models - every declared model of the SDK model.
   * @returns `true` when some composed model, or a model it composes, requires a property.
   */
  hasRequiredProperty(
    source: Pick<IComposedTypeSource, 'composedModels'>,
    models: readonly IModelDefinition[],
  ): boolean {
    if (source.composedModels.length === 0) {
      return false;
    }
    const definitions = new Map(models.map((definition) => [definition.name, definition]));
    return source.composedModels
      .flatMap(({ name }) => this.listModelParts(name, definitions, new Set()))
      .some(({ properties }) => properties.some(({ isRequired }) => isRequired));
  }

  /**
   * Whether a composition can be written as `interface X extends …`, as `buildHeritage` decides it.
   */
  private canExtend(
    source: IComposedTypeSource,
    definitions: ReadonlyMap<string, IModelDefinition>,
    visiting: ReadonlySet<string>,
  ): boolean {
    const { composedModels, unmergedTypes } = source;
    return (
      composedModels.length > 0 &&
      unmergedTypes.length === 0 &&
      composedModels.every(({ name }) => this.isInterfaceModel(name, definitions, visiting)) &&
      !this.hasOptionalityMismatch(source, definitions)
    );
  }

  /**
   * Whether a declared model is written as an interface, which an interface can extend: no alias, no
   * non-object schema, no part no object can merge, and, when it composes, an `extends` of its own.
   */
  private isInterfaceModel(
    name: string,
    definitions: ReadonlyMap<string, IModelDefinition>,
    visiting: ReadonlySet<string>,
  ): boolean {
    const definition = definitions.get(name);
    if (definition === undefined || visiting.has(name)) {
      return false;
    }
    const isPlain =
      definition.aliasOf === null &&
      definition.nonObjectType === null &&
      definition.unmergedTypes.length === 0;
    return (
      isPlain &&
      (definition.composedModels.length === 0 ||
        this.canExtend(definition, definitions, new Set([...visiting, name])))
    );
  }

  /**
   * Whether two parts of a composition, own properties included, disagree on whether a property is
   * required: an interface cannot extend a base that requires what it declares optional (TS2430), nor
   * two bases that disagree (TS2320).
   */
  private hasOptionalityMismatch(
    source: IComposedTypeSource,
    definitions: ReadonlyMap<string, IModelDefinition>,
  ): boolean {
    const properties = this.listParts(source, definitions).flatMap((part) => part.properties);
    return properties.some((property) =>
      properties.some(
        (other) => other.wireName === property.wireName && other.isRequired !== property.isRequired,
      ),
    );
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
  renderComposed(source: IComposedTypeSource, body: string, renderer: ITypeRenderer): string {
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
    root: IComposedTypeSource,
    scope: IComposedConflictScope,
    specPointer: string | null,
  ): IUnwritableShape[] {
    const { definitions, renderer } = scope;
    const declarations = this.listParts(root, definitions).flatMap(({ label, properties }) =>
      properties.map((property): IComposedPropertyDeclaration => ({
        wireName: property.wireName,
        label,
        typeText: renderer.renderType(property.type),
        isInlineObject: property.type.kind === TypeReferenceKind.object,
      })),
    );
    const conflicts = [...new Set(declarations.map(({ wireName }) => wireName))].flatMap(
      (wireName) => this.describeConflict(subject, wireName, declarations, specPointer),
    );
    const inner = [...root.properties.map(({ type }) => type), ...root.unmergedTypes].flatMap(
      (type) => this.listTypeConflictShapes(subject, type, scope, specPointer),
    );
    return [...conflicts, ...inner];
  }

  /**
   * Lists the parts of a composition: the parts of each model it composes, then its own properties.
   */
  private listParts(
    source: IComposedTypeSource,
    definitions: ReadonlyMap<string, IModelDefinition>,
  ): IComposedPart[] {
    return [
      ...source.composedModels.flatMap(({ name }) =>
        this.listModelParts(name, definitions, new Set()),
      ),
      { label: 'its own properties', properties: source.properties },
    ];
  }

  /**
   * Describes a property the parts of a composition declare with different types, naming each part
   * and its type. Two inline objects are different types even when they have the same shape, because
   * each is written under the name of the type that holds it.
   *
   * @returns one shape, or none when every part gives the property the same type.
   */
  private describeConflict(
    subject: string,
    wireName: string,
    declarations: readonly IComposedPropertyDeclaration[],
    specPointer: string | null,
  ): IUnwritableShape[] {
    const declared = declarations.filter((declaration) => declaration.wireName === wireName);
    if (new Set(declared.map(({ typeText }) => typeText)).size < 2) {
      return [];
    }
    const parts = [...new Set(declared.map(({ label, typeText }) => `${label} (${typeText})`))];
    const separateTypes = declared.every(({ isInlineObject }) => isInlineObject)
      ? '; each part declares its own inline type, so they are separate types'
      : '';
    return [
      toUnwritableShape(
        UnwritableShapeKind.intersection,
        specPointer,
        `${subject}: property ${wireName} is declared with different types by ${parts.join(', ')}${separateTypes}`,
      ),
    ];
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
