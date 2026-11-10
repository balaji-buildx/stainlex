import {
  findDeclaredResponseType,
  type IMethodModel,
  type IModelDefinition,
  type INamingOverrideModel,
  type IResourceModel,
  type ISdkModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { typeNameCategory } from '../constants/type-name-category.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';

/** The kind of shape every naming override TypeScript cannot honour is refused as. */
const refusedKind = UnwritableShapeKind.namingOverride;

/**
 * Lists the `typescript` entries of `x-stainless-naming` that the TypeScript writer refuses (F7, F8),
 * for `UnwritableShapeFinderService`.
 *
 * @remarks
 * Refused as `namingOverride`, owner F7 (phase 2): a `typescript` override on a schema TypeScript writes
 * inline (a type or a union variant), one of a category other than `type_name` on a declared model,
 * and a `type_name` that renames a model to a name another written model or an inferred type
 * already has. No source shows their effect (erratum 33-R1). A model's own `type_name` is honoured
 * by `NamingOverrideService`, so the shapes are listed on the model it renamed.
 *
 * One walker, `listTypeShapes` over `listHeldTypes`, visits every type a model or a method writes,
 * named nested objects and union variants included; every listing here goes through it.
 */
export class NamingOverrideShapeService {
  /**
   * Lists a written model's TypeScript overrides that are refused: one of a category other than
   * `type_name`, and any on the types it writes inline.
   *
   * @param definition - the model, as renamed.
   * @returns one shape per refused override.
   */
  listModelShapes(definition: IModelDefinition): IUnwritableShape[] {
    const subject = `model ${definition.name}`;
    const { specPointer } = definition;
    const otherCategories = definition.namingOverrides.filter(
      ({ target, category }) => target === typescriptTarget && category !== typeNameCategory,
    );
    return [
      ...otherCategories.map(({ category }) =>
        toUnwritableShape(
          refusedKind,
          specPointer,
          `${subject}: an x-stainless-naming ${category} override for typescript`,
        ),
      ),
      ...definition.properties.flatMap(({ type, specPointer: propertyPointer }) =>
        this.listTypeShapes(type, subject, propertyPointer),
      ),
      ...[definition.additionalProperties, definition.nonObjectType, ...definition.unmergedTypes]
        .filter((type) => type !== null)
        .flatMap((type) => this.listTypeShapes(type, subject, specPointer)),
    ];
  }

  /**
   * Lists the TypeScript overrides on the types a written method writes inline: its parameters'
   * and its response's.
   *
   * @param subject - the method, for example `method accounts.create`.
   * @param method - the method.
   * @returns one shape per override.
   */
  listMethodShapes(subject: string, method: IMethodModel): IUnwritableShape[] {
    return [
      ...method.parameters.flatMap(({ type, specPointer }) =>
        this.listTypeShapes(type, subject, specPointer),
      ),
      ...(method.responseType === null
        ? []
        : this.listTypeShapes(method.responseType, subject, method.specPointer)),
    ];
  }

  /**
   * Lists each renamed written model whose TypeScript name another written model, or a params or
   * response type, already has: both would be exported under one name.
   *
   * @param model - the SDK model, as renamed.
   * @param writtenModels - the models TypeScript writes.
   * @returns one shape per clashing rename.
   */
  listClashShapes(
    model: ISdkModel,
    writtenModels: readonly IModelDefinition[],
  ): IUnwritableShape[] {
    const modelNames = writtenModels.map(({ name }) => name);
    const takenNames = new Set([
      ...modelNames.filter((name, index) => modelNames.indexOf(name) !== index),
      ...this.listInferredNames(model.resources, model.client.methods),
    ]);
    return writtenModels.flatMap((definition) =>
      definition.namingOverrides.some(
        ({ target, category }) => target === typescriptTarget && category === typeNameCategory,
      ) && takenNames.has(definition.name)
        ? [
            toUnwritableShape(
              refusedKind,
              definition.specPointer,
              `model ${definition.name}: its x-stainless-naming typescript type_name is a name another type already has`,
            ),
          ]
        : [],
    );
  }

  /**
   * Lists the params and response type names the methods declare, at every depth of the resource
   * tree. A paginated method whose item is named otherwise declares no response type
   * (`findDeclaredResponseType`), so its response name is not listed (Task 493 review, M1).
   */
  private listInferredNames(
    resources: readonly IResourceModel[],
    methods: readonly IMethodModel[],
  ): string[] {
    return [
      ...methods.flatMap((method) =>
        [
          method.paramsTypeName,
          findDeclaredResponseType(method) === null ? null : method.responseTypeName,
        ].filter((name) => name !== null),
      ),
      ...resources.flatMap((resource) =>
        this.listInferredNames(resource.subresources, resource.methods),
      ),
    ];
  }

  /** Lists the TypeScript overrides on a type and every type it holds, union variants included. */
  private listTypeShapes(
    type: TypeReference,
    subject: string,
    specPointer: string | null,
  ): IUnwritableShape[] {
    const carried: Array<[readonly INamingOverrideModel[], string]> = [
      ['namingOverrides' in type ? type.namingOverrides : [], `an inline ${type.kind}`],
      ...(type.kind === TypeReferenceKind.union
        ? type.variants.map(
            ({ name, namingOverrides }): [readonly INamingOverrideModel[], string] => [
              namingOverrides,
              `the union variant ${name}`,
            ],
          )
        : []),
    ];
    return [
      ...carried
        .filter(([overrides]) => overrides.some(({ target }) => target === typescriptTarget))
        .map(([, what]) =>
          toUnwritableShape(
            refusedKind,
            specPointer,
            `${subject}: an x-stainless-naming override for typescript on ${what}, which TypeScript writes inline`,
          ),
        ),
      ...this.listHeldTypes(type).flatMap(([held, pointer]) =>
        this.listTypeShapes(held, subject, pointer ?? specPointer),
      ),
    ];
  }

  /** The types a type holds, each with the pointer of the property holding it when there is one. */
  private listHeldTypes(type: TypeReference): Array<[TypeReference, string | null]> {
    switch (type.kind) {
      case TypeReferenceKind.array:
        return [[type.items, null]];
      case TypeReferenceKind.union:
        return type.variants.map(({ type: variantType }) => [variantType, null]);
      case TypeReferenceKind.object:
        return [
          ...type.properties.map(({ type: propertyType, specPointer }): [TypeReference, string] => [
            propertyType,
            specPointer,
          ]),
          ...[type.additionalProperties, ...type.unmergedTypes]
            .filter((held) => held !== null)
            .map((held): [TypeReference, null] => [held, null]),
        ];
      case TypeReferenceKind.enum:
      case TypeReferenceKind.model:
      case TypeReferenceKind.primitive:
      case TypeReferenceKind.constant:
        return [];
    }
  }
}
