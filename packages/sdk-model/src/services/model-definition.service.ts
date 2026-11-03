import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { SpecPointerService } from '@stainlex/openapi';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import type { IModelDefinition } from '../interfaces/i-model-definition.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { CarriedExtensionService } from './carried-extension.service.js';
import type { NestedTypeNamingService } from './nested-type-naming.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** The object fields of a declared model whose schema is not an object, or an alias: none. */
const noObjectFields: Pick<
  IObjectTypeReference,
  'properties' | 'additionalProperties' | 'composedModels' | 'unmergedTypes'
> = { properties: [], additionalProperties: null, composedModels: [], unmergedTypes: [] };

/**
 * Builds the definitions of the declared models (F7).
 *
 * @remarks
 * A model's fields come from its schema typed as a whole. An alias (`type: alias, to:
 * <resource>.<model>`) and a `param_model` name another declared model by resource and config name;
 * one that names no declared model is `Model/NotFound` (the alias is left out, the link dropped
 * with it). A model whose schema is an `x-stainless-empty-object` has that object as its
 * `nonObjectType`, so a writer that cannot write an empty object yet refuses it rather than writing
 * an interface without properties (F19, M1b).
 */
export class ModelDefinitionService {
  /**
   * @param specPointerService - reads each model's reference as the location of its findings.
   * @param typeReferenceService - builds each model's type.
   * @param nestedTypeNamingService - names the inline objects nested in each model's properties.
   * @param carriedExtensionService - reads each model schema's naming overrides.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly typeReferenceService: TypeReferenceService,
    private readonly nestedTypeNamingService: NestedTypeNamingService,
    private readonly carriedExtensionService: CarriedExtensionService,
  ) {}

  /**
   * Builds the definition of each declared model.
   *
   * @param declaredModels - the models `ModelDeclarationService` resolved.
   * @param context - the schema context, whose declared models make one model's use of another a
   *   model reference.
   * @returns one definition per declared model, in the same order, without an alias whose target is
   *   not declared. A model whose schema is not an object (a union, an enum, a scalar) has no
   *   properties and its type in `nonObjectType`.
   */
  buildModelDefinitions(
    declaredModels: readonly IDeclaredModel[],
    context: ISchemaContext,
  ): IModelDefinition[] {
    return declaredModels.flatMap((declaredModel) => {
      const aliasOf = this.resolveLink(
        declaredModel,
        declaredModel.aliasTarget,
        declaredModels,
        context,
      );
      if (declaredModel.aliasTarget !== null && aliasOf === null) {
        return [];
      }
      return [
        {
          ...this.buildFields(declaredModel, context),
          name: declaredModel.name,
          specPointer: declaredModel.reference?.slice('#'.length) ?? '',
          resourcePath: declaredModel.resourcePath,
          description: declaredModel.schema?.description ?? null,
          aliasOf,
          deprecation: declaredModel.deprecation,
          paramsModelName: this.resolveLink(
            declaredModel,
            declaredModel.paramsModelTarget,
            declaredModels,
            context,
          ),
          excludedTargets: declaredModel.excludedTargets,
          isForced: declaredModel.isForced,
          ...this.readCarriedExtensions(declaredModel, context),
        },
      ];
    });
  }

  /**
   * Builds the definition of each type normalizer V2 shares (F7, D34), after every other type is
   * built.
   *
   * @param context - the schema context, whose `sharedTypes` the build filled; `null` under V1.
   * @returns one definition per shared type, in the order each was first used, under `$shared`.
   *   Building one can share more (a shared schema's own `$ref`s), and those are built too.
   */
  buildSharedModelDefinitions(context: ISchemaContext): IModelDefinition[] {
    const definitions: IModelDefinition[] = [];
    // An array iterator reads the length at each step, so models shared while building are reached.
    for (const sharedModel of context.sharedTypes?.models ?? []) {
      definitions.push(...this.buildModelDefinitions([sharedModel], context));
    }
    return definitions;
  }

  /**
   * Builds a model's fields from its schema typed as a whole: an object's fields, or the type of a
   * schema that is not an object, which a writer must refuse rather than write as an empty model.
   */
  private buildFields(
    declaredModel: IDeclaredModel,
    context: ISchemaContext,
  ): Pick<IModelDefinition, keyof typeof noObjectFields | 'nonObjectType'> {
    if (declaredModel.schema === null || declaredModel.reference === null) {
      return { ...noObjectFields, nonObjectType: null };
    }
    const ownModelPointer = declaredModel.reference.slice('#'.length);
    const type = this.typeReferenceService.buildTypeReference(
      declaredModel.schema,
      { ...context, ownModelPointer },
      this.specPointerService.parse(ownModelPointer) ?? [],
    );
    const scope = this.nestedTypeNamingService.createNestedScope(
      declaredModel.name,
      context.casing,
      declaredModel.location,
      context.collector,
    );
    if (type.kind === TypeReferenceKind.union) {
      const nonObjectType = this.nestedTypeNamingService.nameNestedType(
        type,
        declaredModel.name,
        scope,
        [],
      );
      return { ...noObjectFields, nonObjectType };
    }
    if (type.kind !== TypeReferenceKind.object || type.isEmptyObject) {
      return { ...noObjectFields, nonObjectType: type };
    }
    const { additionalProperties, composedModels, unmergedTypes } = type;
    const properties = this.nestedTypeNamingService.nameNestedProperties(type.properties, scope);
    return { properties, additionalProperties, composedModels, unmergedTypes, nonObjectType: null };
  }

  /**
   * Reads the extensions a declared model's schema hands on for later features (F8, D31): the
   * legacy array suffix (F21), the Go name it keeps (F23) and its naming overrides (F7).
   */
  private readCarriedExtensions(
    declaredModel: IDeclaredModel,
    context: ISchemaContext,
  ): Pick<IModelDefinition, 'hasArraySuffix' | 'keepsGoParamsName' | 'namingOverrides'> {
    const { schema, reference } = declaredModel;
    return {
      hasArraySuffix: schema?.['x-stainless-typescript-use-array-suffix'] === true,
      keepsGoParamsName: schema?.['x-stainless-go-rename-response-model'] === true,
      namingOverrides:
        reference === null
          ? []
          : this.carriedExtensionService.readNamingOverrides(
              schema?.['x-stainless-naming'],
              `${reference.slice('#'.length)}/x-stainless-naming`,
              context,
            ),
    };
  }

  /**
   * Resolves a `<resource>.<model>` link to the declared model's type name.
   *
   * @returns the name, or `null` when there is no link or it names no declared model
   *   (`Model/NotFound`).
   */
  private resolveLink(
    declaredModel: IDeclaredModel,
    target: string | null,
    declaredModels: readonly IDeclaredModel[],
    context: ISchemaContext,
  ): string | null {
    if (target === null) {
      return null;
    }
    const linked = declaredModels.find(
      ({ resourcePath, configName, aliasTarget }) =>
        aliasTarget === null && [...resourcePath, configName].join('.') === target,
    );
    if (linked === undefined) {
      context.collector.add({
        code: 'Model/NotFound',
        severity: DiagnosticSeverity.error,
        message: `The model ${[...declaredModel.resourcePath, declaredModel.configName].join('.')} links to ${target}, which is not a declared model.`,
        location: declaredModel.location,
        target: null,
        fix: 'Name a declared model as <resource>.<model>.',
      });
      return null;
    }
    return linked.name;
  }
}
