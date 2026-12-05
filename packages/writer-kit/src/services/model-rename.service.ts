import {
  type IMethodModel,
  type IModelDefinition,
  type IModelTypeReference,
  type IObjectTypeReference,
  type IPropertyModel,
  type IResourceModel,
  type ISdkModel,
  type IUnionVariantModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

/**
 * Renames declared models everywhere the SDK model names them, so a target writes a renamed copy
 * of the model (F7, F8): the part of honouring a `type_name` override that no language owns.
 *
 * @remarks
 * - The rename reaches every use: model references, aliases, `param_model` links, compositions,
 *   union variants named for the model, and the root of a nested name. The result is a pure
 *   function of the model and the renames, so a target may memoise it.
 * - Which name each model takes (the language's own `type_name`, cased by its own rules) is the
 *   target's: this service only applies the renames it is given.
 */
export class ModelRenameService {
  /**
   * Renames the declared models, everywhere they are named.
   *
   * @param model - the SDK model.
   * @param renames - each renamed model's name, to its new name; models not in it keep theirs.
   * @returns the renamed model: the same model when `renames` is empty.
   */
  renameModels(model: ISdkModel, renames: ReadonlyMap<string, string>): ISdkModel {
    if (renames.size === 0) {
      return model;
    }
    return {
      ...model,
      models: model.models.map((definition) => this.renameModel(definition, renames)),
      resources: model.resources.map((resource) => this.renameResource(resource, renames)),
      client: {
        ...model.client,
        methods: model.client.methods.map((method) => this.renameMethod(method, renames)),
      },
    };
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

  /** Renames the models a method's parameters, response, params composition and body model name. */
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
      bodyModelName:
        method.bodyModelName === null
          ? null
          : (renames.get(method.bodyModelName) ?? method.bodyModelName),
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

  /** A model's new name: its rename, or the name itself. */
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
