import {
  type IObjectTypeReference,
  type IPropertyModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { ITypeShapeLister } from '../interfaces/i-type-shape-lister.js';
import type { NestedTypeDeclarationService } from './nested-type-declaration.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';

/**
 * Lists what a type, an object or a namespace of nested types cannot hold when the TypeScript
 * writer writes it, for `UnwritableShapeFinderService` (design §3C).
 *
 * @remarks
 * Kept beside `TypeDeclarationService`, which writes the types, and walks them as it writes them:
 * a union is listed rather than written, an inline object is checked as written in place, a named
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
   * @param properties - its properties, whose named inline objects are declared, at every depth.
   * @returns the shapes, nested type by nested type, depth first.
   */
  listNestedShapes(rootName: string, properties: readonly IPropertyModel[]): IUnwritableShape[] {
    return this.nestedTypeDeclarationService.listNestedShapes(rootName, properties, this);
  }

  /** {@inheritDoc ITypeShapeLister.listTypeShapes} */
  listTypeShapes(
    reference: TypeReference,
    subject: string,
    specPointer: string | null,
  ): IUnwritableShape[] {
    if (reference.kind === TypeReferenceKind.union) {
      const variantNames = reference.variants.map(({ name }) => name).join(', ');
      return [
        toUnwritableShape(
          UnwritableShapeKind.union,
          specPointer,
          `${subject}: a union of ${variantNames}`,
        ),
      ];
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
