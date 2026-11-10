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
import { typeNameCategory } from '../constants/type-name-category.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Honours the `typescript` `type_name` of `x-stainless-naming` on a declared model (F7, F8): the
 * writer writes a copy of the SDK model with each such model renamed. `NamingOverrideShapeService`
 * lists every other TypeScript override, which the writer refuses.
 *
 * @remarks
 * - A declared model's `typescript` `type_name` is its TypeScript name. The rename reaches every use
 *   (model references, aliases, `param_model` links, compositions, union variants named for the
 *   model, and the namespace its nested types live in), because the writer writes a renamed copy
 *   of the SDK model. Other targets' entries are carried and change nothing here (D31).
 * - A `type_name` is PascalCased with the SDK's casing, as every type name is: `custom_casings` and
 *   the initialisms win over its spelling (`widget` is `Widget`, `api` is `API`, `acme` under
 *   `acme: {pascal: ACME}` is `ACME`). This is ruling M76, "config wins" (Q14), UNCONFIRMED: no
 *   source states the precedence. Within one word only the first letter is re-cased, so
 *   `iOSDevice` becomes `IOSDevice`; a type name never starts lower-case.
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
   * The TypeScript name a model's overrides give it, PascalCased with the SDK's casing, or `null`
   * when they give none.
   */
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
      pagination:
        method.pagination === null
          ? null
          : {
              ...method.pagination,
              itemType: this.renameType(method.pagination.itemType, renames),
            },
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
    const [rootName, ...innerNames] = nestedName?.parentNames ?? [];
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
              parentNames:
                rootName === undefined
                  ? []
                  : [this.renameModelName(rootName, renames), ...innerNames],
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
