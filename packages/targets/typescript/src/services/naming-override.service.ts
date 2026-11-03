import {
  type ICasingModel,
  type IMethodModel,
  type IModelDefinition,
  type IModelTypeReference,
  type INamingOverrideModel,
  type IObjectTypeReference,
  type IPropertyModel,
  type IResourceModel,
  type ISdkModel,
  type IUnionVariantModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The `x-stainless-naming` category that renames a type: the one TypeScript honours on a model. */
const typeNameCategory = 'type_name';

/** The kind of shape every naming override TypeScript cannot honour is refused as. */
const refusedKind = UnwritableShapeKind.namingOverride;

/**
 * Acts on the `typescript` entries of `x-stainless-naming` (F7, F8): renames a declared model whose
 * schema gives a `type_name`, and lists every other TypeScript override, which the writer refuses.
 *
 * @remarks
 * - A declared model's `typescript` `type_name` is its TypeScript name. The rename reaches every use
 *   (model references, aliases, `param_model` links, compositions, union variants named for the
 *   model, and the namespace its nested types live in), because the writer writes a renamed copy
 *   of the SDK model. Other targets' entries are carried and change nothing here (D31).
 * - The name is cased with the SDK's casing, so a `custom_casings` term in it wins over its spelling
 *   in the override (ruling M76, UNCONFIRMED: no source states the precedence).
 * - Refused as `namingOverride`, owner F7 (M2): a `typescript` override on a schema TypeScript
 *   writes inline (a type or a union variant), one of another category on a model, and a rename to
 *   a name another written model or an inferred type already has. No source shows their effect
 *   (erratum 33-R1).
 * - It keeps one memo of the renamed copies, keyed by the SDK model, so `findUnwritableShapes` and
 *   `write` rename one model once. The copy is a pure function of the model.
 */
export class NamingOverrideService {
  private readonly renamedModels = new WeakMap<ISdkModel, ISdkModel>();

  /**
   * @param typeScriptNamingService - cases a `type_name` with the SDK's casing.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Renames each declared model that has a `typescript` `type_name`, everywhere it is named.
   *
   * @param model - the SDK model.
   * @returns the model the writer writes: the same model when nothing is renamed.
   */
  applyTypeNameOverrides(model: ISdkModel): ISdkModel {
    const memo = this.renamedModels.get(model);
    if (memo !== undefined) {
      return memo;
    }
    const renames = new Map(
      model.models.flatMap(({ name, namingOverrides }): Array<[string, string]> => {
        const typeName = this.resolveTypeName(namingOverrides, model.casing);
        return typeName === null || typeName === name ? [] : [[name, typeName]];
      }),
    );
    const renamed =
      renames.size === 0
        ? model
        : {
            ...model,
            models: model.models.map((definition) => this.renameModel(definition, renames)),
            resources: model.resources.map((resource) => this.renameResource(resource, renames)),
            client: {
              ...model.client,
              methods: model.client.methods.map((method) => this.renameMethod(method, renames)),
            },
          };
    this.renamedModels.set(model, renamed);
    return renamed;
  }

  /**
   * Lists a written model's TypeScript overrides that are refused: one of a category other than
   * `type_name`, and any on the types it writes inline.
   *
   * @param definition - the model, as renamed.
   * @returns one shape per refused override.
   */
  listModelShapes(definition: IModelDefinition): IUnwritableShape[] {
    const subject = `model ${definition.name}`;
    const specPointer = definition.specPointer === '' ? null : definition.specPointer;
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
    const inferredNames = new Set(this.listInferredNames(model.resources, model.client.methods));
    return writtenModels.flatMap((definition) => {
      const isRenamed = this.resolveTypeName(definition.namingOverrides, model.casing) !== null;
      const sameNamed = writtenModels.filter(({ name }) => name === definition.name);
      const isClash = sameNamed.length > 1 || inferredNames.has(definition.name);
      return isRenamed && isClash
        ? [
            toUnwritableShape(
              refusedKind,
              definition.specPointer === '' ? null : definition.specPointer,
              `model ${definition.name}: its x-stainless-naming typescript type_name is a name another type already has`,
            ),
          ]
        : [];
    });
  }

  /** The TypeScript name a model's overrides give it, cased with the SDK's casing, or `null`. */
  private resolveTypeName(
    namingOverrides: readonly INamingOverrideModel[],
    casing: ICasingModel,
  ): string | null {
    const override = namingOverrides.find(
      ({ target, category }) => target === typescriptTarget && category === typeNameCategory,
    );
    return override === undefined
      ? null
      : this.typeScriptNamingService.toPascalCase(override.name, casing);
  }

  /** Lists the params and response type names of methods, at every depth of the resource tree. */
  private listInferredNames(
    resources: readonly IResourceModel[],
    methods: readonly IMethodModel[],
  ): string[] {
    return [
      ...methods.flatMap(({ paramsTypeName, responseTypeName }) =>
        [paramsTypeName, responseTypeName].filter((name) => name !== null),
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

  /** Renames a model, the models it names, and the models its types name. */
  private renameModel(
    definition: IModelDefinition,
    renames: ReadonlyMap<string, string>,
  ): IModelDefinition {
    const rename = (name: string): string => this.renameModelName(name, renames);
    return {
      ...definition,
      name: rename(definition.name),
      aliasOf: definition.aliasOf === null ? null : rename(definition.aliasOf),
      paramsModelName:
        definition.paramsModelName === null ? null : rename(definition.paramsModelName),
      properties: this.renameProperties(definition.properties, renames),
      additionalProperties: this.renameNullable(definition.additionalProperties, renames),
      composedModels: this.renameReferences(definition.composedModels, renames),
      unmergedTypes: definition.unmergedTypes.map((type) => this.renameType(type, renames)),
      nonObjectType: this.renameNullable(definition.nonObjectType, renames),
    };
  }

  /** Renames the models a resource's methods name, at every depth. */
  private renameResource(
    resource: IResourceModel,
    renames: ReadonlyMap<string, string>,
  ): IResourceModel {
    return {
      ...resource,
      methods: resource.methods.map((method) => this.renameMethod(method, renames)),
      subresources: resource.subresources.map((child) => this.renameResource(child, renames)),
    };
  }

  /** Renames the models a method's parameters, response and params composition name. */
  private renameMethod(method: IMethodModel, renames: ReadonlyMap<string, string>): IMethodModel {
    return {
      ...method,
      parameters: method.parameters.map((parameter) => ({
        ...parameter,
        type: this.renameType(parameter.type, renames),
      })),
      responseType: this.renameNullable(method.responseType, renames),
      paramsComposedModels: this.renameReferences(method.paramsComposedModels, renames),
    };
  }

  /** Renames the models a type that may be absent names. */
  private renameNullable(
    type: TypeReference | null,
    renames: ReadonlyMap<string, string>,
  ): TypeReference | null {
    return type === null ? null : this.renameType(type, renames);
  }

  /** Renames the models a type names, at every depth. */
  private renameType(type: TypeReference, renames: ReadonlyMap<string, string>): TypeReference {
    switch (type.kind) {
      case TypeReferenceKind.model:
        return { ...type, name: this.renameModelName(type.name, renames) };
      case TypeReferenceKind.array:
        return { ...type, items: this.renameType(type.items, renames) };
      case TypeReferenceKind.object:
        return this.renameObject(type, renames);
      case TypeReferenceKind.union:
        return {
          ...type,
          variants: type.variants.map((variant) => this.renameVariant(variant, renames)),
        };
      case TypeReferenceKind.enum:
      case TypeReferenceKind.primitive:
      case TypeReferenceKind.constant:
        return type;
    }
  }

  /** Renames the models an object names, and the root of its nested name when that is a model. */
  private renameObject(
    type: IObjectTypeReference,
    renames: ReadonlyMap<string, string>,
  ): IObjectTypeReference {
    const { nestedName } = type;
    const [rootName = '', ...innerNames] = nestedName?.parentNames ?? [];
    return {
      ...type,
      properties: this.renameProperties(type.properties, renames),
      additionalProperties: this.renameNullable(type.additionalProperties, renames),
      composedModels: this.renameReferences(type.composedModels, renames),
      unmergedTypes: type.unmergedTypes.map((unmerged) => this.renameType(unmerged, renames)),
      nestedName:
        nestedName === null
          ? null
          : {
              ...nestedName,
              parentNames: [this.renameModelName(rootName, renames), ...innerNames],
            },
    };
  }

  /** Renames a variant's type, and its name when it is named for the model it is. */
  private renameVariant(
    variant: IUnionVariantModel,
    renames: ReadonlyMap<string, string>,
  ): IUnionVariantModel {
    const isModelNamed =
      variant.type.kind === TypeReferenceKind.model && variant.type.name === variant.name;
    return {
      ...variant,
      name: isModelNamed ? this.renameModelName(variant.name, renames) : variant.name,
      type: this.renameType(variant.type, renames),
    };
  }

  /** A model's TypeScript name: its rename, or the name itself. */
  private renameModelName(name: string, renames: ReadonlyMap<string, string>): string {
    return renames.get(name) ?? name;
  }

  /** Renames some model references. */
  private renameReferences(
    references: readonly IModelTypeReference[],
    renames: ReadonlyMap<string, string>,
  ): IModelTypeReference[] {
    return references.map((reference) => ({
      ...reference,
      name: this.renameModelName(reference.name, renames),
    }));
  }

  /** Renames the models some properties' types name. */
  private renameProperties(
    properties: readonly IPropertyModel[],
    renames: ReadonlyMap<string, string>,
  ): IPropertyModel[] {
    return properties.map((property) => ({
      ...property,
      type: this.renameType(property.type, renames),
    }));
  }
}
