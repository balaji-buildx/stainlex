import { type IModelDefinition, type TypeReference, TypeReferenceKind } from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { typeNestingLimit } from '../constants/type-nesting-limit.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { IDeclaredType } from '../interfaces/i-declared-type.js';
import type { INestedTypeHolder } from '../interfaces/i-nested-type-holder.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ITypeShapeLister } from '../interfaces/i-type-shape-lister.js';
import type { ComposedTypeService } from './composed-type.service.js';
import type { NestedTypeDeclarationService } from './nested-type-declaration.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypePositionService } from './type-position.service.js';

/**
 * Lists what a type, an object or a namespace of nested types cannot hold when the TypeScript
 * writer writes it, for `UnwritableShapeFinderService` (design §3C).
 *
 * @remarks
 * Kept beside `TypeDeclarationService`, which writes the types, and walks them as it writes them:
 * a union is listed through its variants, an inline object is checked as written in place, a named
 * nested object as an interface in its namespace.
 */
export class TypeShapeService implements ITypeShapeLister {
  /**
   * @param typeDeclarationService - spells a property's type, as the writer writes it.
   * @param nestedTypeDeclarationService - walks the nested types a namespace declares.
   * @param composedTypeService - lists the properties a composition declares with different types.
   * @param typePositionService - lists the models a type uses, as the writer imports them.
   */
  constructor(
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly nestedTypeDeclarationService: NestedTypeDeclarationService,
    private readonly composedTypeService: ComposedTypeService,
    private readonly typePositionService: TypePositionService,
  ) {}

  /**
   * Lists a declared model whose type alias leads back to itself through the models it aliases, as
   * `type FrontCard = BackCard; type BackCard = FrontCard | null`, which TypeScript rejects (TS2456).
   * How Stainless treats such a cycle is UNCONFIRMED (D38), so it is refused.
   *
   * @param definition - the declared model.
   * @param subject - names it, for example `model FrontCard`.
   * @param scope - holds every declared model by name.
   * @returns one `aliasCycle` shape when the model is on a cycle, else nothing.
   */
  listAliasCycleShapes(
    definition: IModelDefinition,
    subject: string,
    scope: ITypeScope,
  ): IUnwritableShape[] {
    const visited = new Set<string>([definition.name]);
    let aliasedName = this.findAliasedModelName(definition);
    while (aliasedName !== null && !visited.has(aliasedName)) {
      visited.add(aliasedName);
      const aliased = scope.definitions.get(aliasedName);
      aliasedName = aliased === undefined ? null : this.findAliasedModelName(aliased);
    }
    if (aliasedName !== definition.name) {
      return [];
    }
    return [
      toUnwritableShape(
        UnwritableShapeKind.aliasCycle,
        definition.specPointer,
        `${subject}: a type alias whose aliased models lead back to it`,
      ),
    ];
  }

  /**
   * Lists the properties two parts of a composition declare with different types, in an object or
   * model and in every inline object it holds.
   *
   * @param subject - what the object is, for example `model Account`.
   * @param root - the composed object or model.
   * @param scope - where the object is written, and every declared model by name.
   * @param specPointer - the spec node that locates a finding, or `null`.
   * @returns one shape per such property.
   */
  listConflictShapes(
    subject: string,
    root: IComposedTypeSource,
    scope: ITypeScope,
    specPointer: string | null,
  ): IUnwritableShape[] {
    return this.composedTypeService.listConflictShapes(
      subject,
      root,
      { typeScope: scope, renderer: this.typeDeclarationService },
      specPointer,
    );
  }

  /**
   * Lists the same conflicts in the inline objects a type holds, through arrays and union variants.
   *
   * @param subject - what holds the type, for example `the response of method accounts.list`.
   * @param type - the type to search.
   * @param scope - where the object is written, and every declared model by name.
   * @param specPointer - the spec node that locates a finding, or `null`.
   * @returns one shape per such property.
   */
  listTypeConflictShapes(
    subject: string,
    type: TypeReference,
    scope: ITypeScope,
    specPointer: string | null,
  ): IUnwritableShape[] {
    return this.composedTypeService.listTypeConflictShapes(
      subject,
      type,
      { typeScope: scope, renderer: this.typeDeclarationService },
      specPointer,
    );
  }

  /** {@inheritDoc ITypeShapeLister.listModelNames} */
  listModelNames(reference: TypeReference, scope: ITypeScope): string[] {
    return this.typePositionService.listModelNames(reference, scope);
  }

  /**
   * Lists what the namespace of a named type's nested types cannot hold, as
   * `buildNestedNamespaces` would declare it.
   *
   * @param rootName - the named type, for example `AccountCreateParams`.
   * @param holders - its properties, or the union it is, whose named inline objects are declared, at
   *   every depth.
   * @param scope - where the named type is written.
   * @returns the shapes, nested type by nested type, depth first.
   */
  listNestedShapes(
    rootName: string,
    holders: readonly INestedTypeHolder[],
    scope: ITypeScope,
  ): IUnwritableShape[] {
    return this.nestedTypeDeclarationService.listNestedShapes(rootName, holders, scope, this);
  }

  /** {@inheritDoc ITypeShapeLister.listTypeShapes} */
  listTypeShapes(
    reference: TypeReference,
    subject: string,
    specPointer: string | null,
  ): IUnwritableShape[] {
    if (reference.kind === TypeReferenceKind.union && reference.variants.length === 0) {
      return [
        toUnwritableShape(
          UnwritableShapeKind.emptyUnion,
          specPointer,
          `${subject}: a union whose every variant is excluded from typescript`,
        ),
      ];
    }
    if (reference.kind === TypeReferenceKind.union) {
      return reference.variants.flatMap((variant) =>
        this.listTypeShapes(variant.type, subject, specPointer),
      );
    }
    if (reference.kind === TypeReferenceKind.array) {
      return this.listTypeShapes(reference.items, subject, specPointer);
    }
    const isInlineObject =
      reference.kind === TypeReferenceKind.object && reference.nestedName === null;
    return isInlineObject ? this.listMemberTypeShapes(subject, reference, specPointer) : [];
  }

  /** {@inheritDoc ITypeShapeLister.listMemberTypeShapes} */
  listMemberTypeShapes(
    subject: string,
    members: Pick<IComposedTypeSource, 'properties' | 'additionalProperties'>,
    specPointer: string | null,
  ): IUnwritableShape[] {
    const { additionalProperties, properties } = members;
    return [
      ...properties.flatMap((property) =>
        this.listTypeShapes(property.type, subject, property.specPointer),
      ),
      ...(additionalProperties === null
        ? []
        : this.listTypeShapes(additionalProperties, subject, specPointer)),
    ];
  }

  /**
   * Lists a declared type whose object types nest deeper than `typeNestingLimit`, which the
   * formatter could not format.
   *
   * @param subject - the declared type, for example `model Account`.
   * @param memberTypes - the types it is made of: its properties' types, or the one type it
   *   aliases. The declared type itself is the first level.
   * @param specPointer - the spec node that locates the finding, or `null`.
   * @returns one shape when it is too deep, else none.
   */
  listNestingShapes(
    subject: string,
    memberTypes: readonly TypeReference[],
    specPointer: string | null,
  ): IUnwritableShape[] {
    const depth = 1 + this.measureDeepest(memberTypes);
    return depth > typeNestingLimit
      ? [
          toUnwritableShape(
            UnwritableShapeKind.nestingDepth,
            specPointer,
            `${subject}: types nested ${String(depth)} levels deep, deeper than the ${String(typeNestingLimit)} levels it formats`,
          ),
        ]
      : [];
  }

  /** How many object levels the deepest of some types holds. */
  private measureDeepest(references: readonly TypeReference[]): number {
    return Math.max(0, ...references.map((reference) => this.measureNesting(reference)));
  }

  /**
   * How many object levels a type holds: an object counts one, plus its deepest member. A model is
   * declared on its own, so it does not count; a union is as deep as its deepest variant.
   */
  private measureNesting(reference: TypeReference): number {
    if (reference.kind === TypeReferenceKind.array) {
      return this.measureNesting(reference.items);
    }
    if (reference.kind === TypeReferenceKind.union) {
      return this.measureDeepest(reference.variants.map(({ type }) => type));
    }
    if (reference.kind !== TypeReferenceKind.object) {
      return 0;
    }
    const { additionalProperties, properties } = reference;
    const memberTypes = properties.map(({ type }) => type);
    return (
      1 +
      this.measureDeepest(
        additionalProperties === null ? memberTypes : [...memberTypes, additionalProperties],
      )
    );
  }

  /**
   * Names the model a declared model is written as a type alias of, one hop of the chain
   * `listAliasCycleShapes` follows.
   *
   * @param definition - the declared model's definition.
   * @returns its config alias (`aliasOf`) when it has one; else the model its schema collapses to,
   *   a lone `$ref` written `type X = Y` (Q33); else `null`, because the model is written as its
   *   own declaration and ends the chain.
   */
  private findAliasedModelName({ aliasOf, nonObjectType }: IModelDefinition): string | null {
    if (aliasOf !== null) {
      return aliasOf;
    }
    return nonObjectType?.kind === TypeReferenceKind.model ? nonObjectType.name : null;
  }

  /**
   * Lists what a type declared as a response type is (a method's response, a websocket event union
   * or query) cannot be written with: an interface of its
   * properties under its name when it is a plain object, else written in place, and the nested
   * types of an object either way, as `ResourceTypeDeclarationService` declares them.
   *
   * @param declared - the type, its name, how the findings name it and the config key that locates
   *   them.
   * @param scope - where the type is written.
   * @returns the shapes: what the type holds, then its nested types and how deep they nest; a
   *   finding with no config key of its own carries the declared type's.
   */
  listDeclaredTypeShapes(declared: IDeclaredType, scope: ITypeScope): IUnwritableShape[] {
    const { configKeyPath } = declared;
    return this.listDeclaredTypeBodyShapes(declared, scope).map((shape) =>
      configKeyPath === null || shape.configKeyPath !== null ? shape : { ...shape, configKeyPath },
    );
  }

  /**
   * Lists what a declared type's body cannot hold, as `listDeclaredTypeShapes` describes, before the
   * findings are located at its config key.
   *
   * @param declared - the type, its name and how the findings name it.
   * @param scope - where the type is written.
   * @returns the shapes.
   */
  private listDeclaredTypeBodyShapes(
    declared: IDeclaredType,
    scope: ITypeScope,
  ): IUnwritableShape[] {
    const { typeDeclarationService } = this;
    const { name, type, subject, specPointer } = declared;
    const nestedShapes = [
      ...this.listNestingShapes(subject, this.listResponseMemberTypes(type), specPointer),
      ...(name === null
        ? []
        : this.listNestedShapes(
            name,
            typeDeclarationService.toResponseHolders(type, specPointer),
            scope,
          )),
    ];
    if (name === null || !typeDeclarationService.isInterfaceResponse(type)) {
      return [...this.listTypeShapes(type, subject, specPointer), ...nestedShapes];
    }
    return [
      ...this.listMemberTypeShapes(`${declared.declaredKind} ${name}`, type, specPointer),
      ...nestedShapes,
    ];
  }

  /**
   * Lists the types a response is made of, as its nesting is measured: an object's property types
   * and its extra-properties type (a map is written in place, its values nested inside it), or the
   * one type any other response is.
   */
  private listResponseMemberTypes(responseType: TypeReference): TypeReference[] {
    if (responseType.kind !== TypeReferenceKind.object) {
      return [responseType];
    }
    const { additionalProperties, properties } = responseType;
    const propertyTypes = properties.map(({ type }) => type);
    return additionalProperties === null ? propertyTypes : [...propertyTypes, additionalProperties];
  }
}
