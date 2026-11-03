import {
  type IObjectTypeReference,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { typeNestingLimit } from '../constants/type-nesting-limit.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { INestedTypeHolder } from '../interfaces/i-nested-type-holder.js';
import type { ITypeShapeLister } from '../interfaces/i-type-shape-lister.js';
import type { NestedTypeDeclarationService } from './nested-type-declaration.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';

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
   * @param typeDeclarationService - lists the models a type uses, as the writer imports them.
   * @param nestedTypeDeclarationService - walks the nested types a namespace declares.
   */
  constructor(
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly nestedTypeDeclarationService: NestedTypeDeclarationService,
  ) {}

  /** {@inheritDoc ITypeShapeLister.listModelNames} */
  listModelNames(reference: TypeReference): string[] {
    return this.typeDeclarationService.listModelNames(reference);
  }

  /**
   * Lists what the namespace of a named type's nested types cannot hold, as
   * `buildNestedNamespaces` would declare it.
   *
   * @param rootName - the named type, for example `AccountCreateParams`.
   * @param holders - its properties, or the union it is, whose named inline objects are declared, at
   *   every depth.
   * @returns the shapes, nested type by nested type, depth first.
   */
  listNestedShapes(rootName: string, holders: readonly INestedTypeHolder[]): IUnwritableShape[] {
    return this.nestedTypeDeclarationService.listNestedShapes(rootName, holders, this);
  }

  /** {@inheritDoc ITypeShapeLister.listTypeShapes} */
  listTypeShapes(
    reference: TypeReference,
    subject: string,
    specPointer: string | null,
  ): IUnwritableShape[] {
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
    return isInlineObject ? this.listInlineObjectShapes(reference, subject, specPointer) : [];
  }

  /**
   * Lists what an inline object, written in place, cannot hold, and what its members' types cannot.
   */
  private listInlineObjectShapes(
    reference: IObjectTypeReference,
    subject: string,
    specPointer: string | null,
  ): IUnwritableShape[] {
    const { additionalProperties, properties } = reference;
    return [
      ...this.listObjectShapes(`${subject}, an inline object`, reference, false, specPointer),
      ...(additionalProperties === null
        ? properties.flatMap((property) =>
            this.listTypeShapes(property.type, subject, property.specPointer),
          )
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

  /** {@inheritDoc ITypeShapeLister.listObjectShapes} */
  listObjectShapes(
    subject: string,
    reference: Pick<
      IObjectTypeReference,
      'composedModels' | 'unmergedTypes' | 'additionalProperties' | 'properties' | 'isEmptyObject'
    >,
    isInterface: boolean,
    specPointer: string | null,
  ): IUnwritableShape[] {
    const { composedModels, unmergedTypes, additionalProperties, properties } = reference;
    const hasExtraProperties =
      additionalProperties !== null && (isInterface || properties.length > 0);
    const reasons: Array<[UnwritableShapeKind, boolean, string]> = [
      [
        UnwritableShapeKind.emptyObject,
        reference.isEmptyObject,
        'an x-stainless-empty-object object',
      ],
      [
        UnwritableShapeKind.intersection,
        unmergedTypes.length > 0,
        `an intersection with a ${unmergedTypes.map(({ kind }) => kind).join(', ')} (allOf, or oneOf/anyOf beside properties)`,
      ],
      [
        UnwritableShapeKind.composition,
        composedModels.length > 0,
        `an allOf composition of ${composedModels.map(({ name }) => name).join(', ')}`,
      ],
      [
        UnwritableShapeKind.propertiesWithAdditionalProperties,
        hasExtraProperties,
        'properties together with additionalProperties (D41)',
      ],
    ];
    return reasons.flatMap(([kind, isPresent, reason]) =>
      isPresent ? [toUnwritableShape(kind, specPointer, `${subject}: ${reason}`)] : [],
    );
  }
}
