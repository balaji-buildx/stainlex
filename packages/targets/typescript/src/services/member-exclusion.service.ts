import {
  type IMethodModel,
  type IModelDefinition,
  type IObjectTypeReference,
  type IPropertyModel,
  type IResourceModel,
  type ISdkModel,
  type IUnionVariantModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { ParamsFieldNamingService } from './params-field-naming.service.js';

/**
 * Omits what the config and the spec exclude from TypeScript (F7, D47): a property, a body field
 * or a union variant whose `excludedTargets` names `typescript` is not part of the SDK the writer
 * writes.
 *
 * @remarks
 * - The writer writes a copy of the SDK model with each excluded member removed, so every reader
 *   sees one model: the interfaces, the params types, the method signatures, the test values and
 *   the list of unwritable shapes (`findUnwritableShapes` reads the same copy, so a shape of an
 *   omitted member is never refused). Other targets' exclusions change nothing here: the model
 *   keeps the member for them (D31).
 * - The copy is a pure function of the model, kept in one memo keyed by the SDK model, so
 *   `findUnwritableShapes` and `write` omit once.
 * - A query parameter and a body field of one name are keyed apart, `query_<name>` and `body_<name>`,
 *   once the excluded members are gone (TS-3, F21), so every reader sees the names the writer writes.
 * - A union whose every variant is excluded keeps no variant, so its holder (a property, a body
 *   field or a union variant, or a list of it) is omitted as an excluded member is: no source shows
 *   what Stainless writes then, so nothing is written for it (UNCONFIRMED, task 116).
 */
export class MemberExclusionService {
  private readonly writtenModels = new WeakMap<ISdkModel, ISdkModel>();

  /**
   * @param paramsFieldNamingService - keys a query and a body field of one name apart.
   */
  constructor(private readonly paramsFieldNamingService: ParamsFieldNamingService) {}

  /**
   * Omits the excluded members from the SDK model, at every depth.
   *
   * @param model - the SDK model.
   * @returns the model the writer writes.
   */
  omitExcludedMembers(model: ISdkModel): ISdkModel {
    const memo = this.writtenModels.get(model);
    if (memo !== undefined) {
      return memo;
    }
    const written: ISdkModel = {
      ...model,
      models: model.models.map((definition) => this.omitFromModel(definition)),
      resources: model.resources.map((resource) => this.omitFromResource(resource)),
      client: {
        ...model.client,
        methods: model.client.methods.map((method) => this.omitFromMethod(method)),
      },
    };
    this.writtenModels.set(model, written);
    return written;
  }

  /** Omits the excluded members of a declared model's properties and types. */
  private omitFromModel(definition: IModelDefinition): IModelDefinition {
    return {
      ...definition,
      properties: this.omitFromProperties(definition.properties),
      additionalProperties: this.omitFromNullable(definition.additionalProperties),
      unmergedTypes: definition.unmergedTypes.map((type) => this.omitFromType(type)),
      nonObjectType: this.omitFromNullable(definition.nonObjectType),
    };
  }

  /** Omits the excluded members of a resource's methods, at every depth. */
  private omitFromResource(resource: IResourceModel): IResourceModel {
    return {
      ...resource,
      methods: resource.methods.map((method) => this.omitFromMethod(method)),
      subresources: resource.subresources.map((child) => this.omitFromResource(child)),
    };
  }

  /**
   * Omits the excluded body fields of a method, and the excluded members its types hold, then names
   * a query and a body field of one name apart (`ParamsFieldNamingService`, TS-3): the clash is
   * judged on the fields that stay.
   */
  private omitFromMethod(method: IMethodModel): IMethodModel {
    return {
      ...method,
      parameters: this.paramsFieldNamingService.renameClashingParamsFields(
        method.parameters
          .filter(({ excludedTargets }) => this.isWritten(excludedTargets))
          .map((parameter) => ({ ...parameter, type: this.omitFromType(parameter.type) }))
          .filter(({ type }) => !this.isEmptied(type)),
        method.bodyParameterName,
      ),
      responseType: this.omitFromNullable(method.responseType),
      pagination:
        method.pagination === null
          ? null
          : { ...method.pagination, itemType: this.omitFromType(method.pagination.itemType) },
    };
  }

  /** Omits the excluded members of a type that may be absent. */
  private omitFromNullable(type: TypeReference | null): TypeReference | null {
    return type === null ? null : this.omitFromType(type);
  }

  /** Omits the excluded members of a type, at every depth. */
  private omitFromType(type: TypeReference): TypeReference {
    switch (type.kind) {
      case TypeReferenceKind.array:
        return { ...type, items: this.omitFromType(type.items) };
      case TypeReferenceKind.object:
        return this.omitFromObject(type);
      case TypeReferenceKind.union:
        return { ...type, variants: this.omitFromVariants(type.variants) };
      case TypeReferenceKind.model:
      case TypeReferenceKind.enum:
      case TypeReferenceKind.primitive:
      case TypeReferenceKind.constant:
        return type;
    }
  }

  /** Omits the excluded members of an inline object. */
  private omitFromObject(type: IObjectTypeReference): IObjectTypeReference {
    return {
      ...type,
      properties: this.omitFromProperties(type.properties),
      additionalProperties: this.omitFromNullable(type.additionalProperties),
      unmergedTypes: type.unmergedTypes.map((unmerged) => this.omitFromType(unmerged)),
    };
  }

  /** Drops the properties excluded from TypeScript, and the excluded members of the rest. */
  private omitFromProperties(properties: readonly IPropertyModel[]): IPropertyModel[] {
    return properties
      .filter(({ excludedTargets }) => this.isWritten(excludedTargets))
      .map((property) => ({ ...property, type: this.omitFromType(property.type) }))
      .filter(({ type }) => !this.isEmptied(type));
  }

  /** Drops the variants excluded from TypeScript, and the excluded members of the rest. */
  private omitFromVariants(variants: readonly IUnionVariantModel[]): IUnionVariantModel[] {
    return variants
      .filter(({ excludedTargets }) => this.isWritten(excludedTargets))
      .map((variant) => ({ ...variant, type: this.omitFromType(variant.type) }))
      .filter(({ type }) => !this.isEmptied(type));
  }

  /**
   * Whether an omitted type lost every variant: a union with none, or a list of one. Its holder is
   * dropped, so a variant that empties its own union empties that union's holder in turn.
   */
  private isEmptied(type: TypeReference): boolean {
    if (type.kind === TypeReferenceKind.array) {
      return this.isEmptied(type.items);
    }
    return type.kind === TypeReferenceKind.union && type.variants.length === 0;
  }

  /** Whether TypeScript writes a member: its `excludedTargets` does not name `typescript`. */
  private isWritten(excludedTargets: readonly string[]): boolean {
    return !excludedTargets.includes(typescriptTarget);
  }
}
