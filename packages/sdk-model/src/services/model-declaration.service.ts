import type { IResourceConfig } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';
import type { IOpenApiSchema } from '@stainlex/openapi';

import { reservedNamePrefix } from '../constants/reserved-resource-names.constant.js';
import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IModelDeclarationParts } from '../interfaces/i-model-declaration-parts.js';
import type { IModelDeclarationSource } from '../interfaces/i-model-declaration-source.js';

/**
 * Reads the declared models: every `resources.<r>.models` entry, at any depth of `subresources`,
 * then every `x-stainless-model` (F7, F8), with the schema each one names and the attributes its
 * declaration gives.
 *
 * @remarks
 * `ModelReferenceService` turns each `openapi_uri` and each `deduplicate` entry into a canonical
 * reference, refusing what it cannot read. `type: alias` declares an alias, resolved by
 * `ModelDefinitionService`.
 *
 * A listed copy renders as the model wherever the type walk meets it. An inline request-body root
 * listed in `deduplicate` changes nothing, because a body is flattened into parameters whether or
 * not it is a model, as a `$ref` body to the model is.
 *
 * Two declarations with one type name are `Model/DuplicateName` (the later is dropped); two models
 * of one schema, by its own reference or a `deduplicate` entry, are `Model/DuplicateDefinition`
 * (both kept, the first holding the schema's uses).
 * An `x-stainless-model` naming a model the config already declares adds nothing: the config wins.
 */
export class ModelDeclarationService {
  /**
   * @param parts - the model-reference service that reads each schema value, the type-reference
   *   service that follows each reference, the attribute, extension, naming and schema-diagnostic
   *   services and the key-path writer.
   */
  constructor(private readonly parts: IModelDeclarationParts) {}

  /**
   * Resolves every declared model's schema and attributes.
   *
   * @param context - the config, its key order and positions, the spec, the casing and the collector.
   * @returns the config's models in source order across resources, then the spec's in spec order,
   *   without those whose schema cannot be found and the later of two with one name.
   */
  resolveDeclaredModels(context: IModelDeclarationContext): IDeclaredModel[] {
    const configModels = this.listConfigSources(context).flatMap((source) =>
      this.declare(source, context),
    );
    const specModels = this.parts.modelExtensionService
      .listSpecDeclarations(context, configModels)
      .flatMap((source) => this.declare(source, context));
    return this.dropDuplicates([...configModels, ...specModels], context);
  }

  /**
   * Lists every reference a declared model covers, in source order: its own reference, when it has
   * a schema, then each of its `deduplicate` entries (erratum 33-R3(1)): what the SDK-model
   * build keys its model-by-reference lookup on.
   *
   * @param declaredModels - the declared models, in source order.
   * @returns each covered reference paired with the name of the model that covers it.
   */
  listModelReferences(declaredModels: readonly IDeclaredModel[]): Array<[string, string]> {
    return declaredModels.flatMap(
      ({ name, reference, schema, duplicateReferences }): Array<[string, string]> =>
        [...(reference === null || schema === null ? [] : [reference]), ...duplicateReferences].map(
          (covered) => [covered, name],
        ),
    );
  }

  /**
   * Lists the models of every resource in source order, `$shared` included: a resource's own, then
   * those of its sub-resources, to any depth.
   */
  private listConfigSources(context: IModelDeclarationContext): IModelDeclarationSource[] {
    const { config, keyOrder } = context;
    return keyOrder
      .listChildNames(['resources'])
      .flatMap((name) =>
        this.listResourceSources(['resources', name], [name], config.resources?.[name], context),
      );
  }

  /**
   * Lists one resource's `models` entries, then its sub-resources', depth first. A sub-resource
   * named with the reserved `$` prefix is refused by the resource tree, so its models are not read.
   *
   * @param keyTokens - the resource's config key tokens, for example `['resources', 'accounts']`.
   * @param resourcePath - the resource's names from the top, for example `['accounts']`.
   * @param resourceConfig - the resource's config, or `undefined` when its value is empty.
   * @param context - the declaration context.
   */
  private listResourceSources(
    keyTokens: readonly string[],
    resourcePath: readonly string[],
    resourceConfig: IResourceConfig | undefined,
    context: IModelDeclarationContext,
  ): IModelDeclarationSource[] {
    const { keyOrder } = context;
    const ownSources = keyOrder.listChildNames([...keyTokens, 'models']).flatMap((configName) => {
      const value = resourceConfig?.models?.[configName];
      if (value === undefined) {
        return [];
      }
      return [
        {
          resourcePath,
          configName,
          modelConfig: typeof value === 'string' ? { openapi_uri: value } : value,
          location: this.locateConfigKey([...keyTokens, 'models', configName], context),
        },
      ];
    });
    const subresourceTokens = [...keyTokens, 'subresources'];
    const subresourceSources = keyOrder
      .listChildNames(subresourceTokens)
      .filter((name) => !name.startsWith(reservedNamePrefix))
      .flatMap((name) =>
        this.listResourceSources(
          [...subresourceTokens, name],
          [...resourcePath, name],
          resourceConfig?.subresources?.[name],
          context,
        ),
      );
    return [...ownSources, ...subresourceSources];
  }

  /**
   * Resolves one declaration into a declared model.
   *
   * @returns the model, or nothing when its schema cannot be found or an alias names no target.
   */
  private declare(
    source: IModelDeclarationSource,
    context: IModelDeclarationContext,
  ): IDeclaredModel[] {
    const { modelConfig } = source;
    if (modelConfig.type === 'alias') {
      if (modelConfig.to === undefined) {
        this.parts.modelReferenceService.reportNotFound(
          source,
          'is an alias that gives no to',
          context,
        );
        return [];
      }
      return [
        this.toDeclaredModel(
          source,
          { reference: null, schema: null, aliasTarget: modelConfig.to },
          context,
        ),
      ];
    }
    const reference = this.parts.modelReferenceService.resolveReference(source, context);
    const schema =
      reference === null
        ? null
        : this.parts.typeReferenceService.resolveSchema({ $ref: reference }, context);
    return schema === null
      ? []
      : [this.toDeclaredModel(source, { reference, schema, aliasTarget: null }, context)];
  }

  /** Builds a declared model from its declaration and what it names. */
  private toDeclaredModel(
    source: IModelDeclarationSource,
    target: Pick<IDeclaredModel, 'reference' | 'schema' | 'aliasTarget'>,
    context: IModelDeclarationContext,
  ): IDeclaredModel {
    return {
      ...this.readAttributes(source, target.schema, target.reference, context),
      ...target,
      name: this.parts.modelNamingService.resolveTypeName(source.configName, context.casing),
      configName: source.configName,
      resourcePath: source.resourcePath,
      location: source.location,
    };
  }

  /** Reads the attributes a declaration and its schema give a model. */
  private readAttributes(
    source: IModelDeclarationSource,
    schema: IOpenApiSchema | null,
    reference: string | null,
    context: IModelDeclarationContext,
  ): Pick<
    IDeclaredModel,
    | 'paramsModelTarget'
    | 'deprecation'
    | 'excludedTargets'
    | 'isForced'
    | 'isParamsForced'
    | 'duplicateReferences'
  > {
    const { modelAttributeService, schemaDiagnosticService } = this.parts;
    const { modelConfig } = source;
    const schemaPointer =
      reference === null ? '' : schemaDiagnosticService.toSchemaPointer(reference);
    return {
      paramsModelTarget: modelConfig.param_model ?? null,
      deprecation: modelAttributeService.resolveDeprecation(source, schema, schemaPointer, context),
      excludedTargets: modelAttributeService.resolveExcludedTargets(
        source,
        schema,
        schemaPointer,
        context,
      ),
      isForced: modelConfig.force_generation === true,
      isParamsForced: modelConfig.force_params_generation === true,
      duplicateReferences: this.parts.modelReferenceService.resolveDuplicateReferences(
        source,
        context,
      ),
    };
  }

  /**
   * Drops the later of two models with one type name (`Model/DuplicateName`) and reports a model
   * whose schema an earlier one already names (`Model/DuplicateDefinition`).
   */
  private dropDuplicates(
    declaredModels: readonly IDeclaredModel[],
    context: IModelDeclarationContext,
  ): IDeclaredModel[] {
    const kept: IDeclaredModel[] = [];
    for (const model of declaredModels) {
      const sameName = kept.find(({ name }) => name === model.name);
      if (sameName === undefined) {
        this.reportSharedSchema(model, kept, context);
        kept.push(model);
      } else {
        context.collector.add({
          code: 'Model/DuplicateName',
          severity: DiagnosticSeverity.error,
          message: `The model ${this.parts.modelNamingService.formatModelLink(model.resourcePath, model.configName)} is named ${model.name}, as ${this.parts.modelNamingService.formatModelLink(sameName.resourcePath, sameName.configName)} already is, so it is left out.`,
          location: model.location,
          target: null,
          fix: 'Give one of the two models another name.',
        });
      }
    }
    return kept;
  }

  /**
   * Reports a model that covers a schema reference an earlier model already covers, by its own
   * reference or a `deduplicate` entry. A model covers only the `$ref`s to its own schema and the
   * schemas it deduplicates, so two models whose schemas are merely equal each keep their own
   * (erratum 33-R3(1), ruling R8).
   */
  private reportSharedSchema(
    model: IDeclaredModel,
    earlierModels: readonly IDeclaredModel[],
    context: IModelDeclarationContext,
  ): void {
    const coveredReferences = this.listCoveredReferences(model);
    const earlier = earlierModels.find((candidate) =>
      this.listCoveredReferences(candidate).some((reference) =>
        coveredReferences.includes(reference),
      ),
    );
    if (earlier !== undefined) {
      context.collector.add({
        code: 'Model/DuplicateDefinition',
        severity: DiagnosticSeverity.warning,
        message: `The model ${model.name} has the same schema as ${earlier.name}, which names every use of it.`,
        location: model.location,
        target: null,
        fix: `Declare the schema once, or alias ${model.name} to ${earlier.name} with type: alias.`,
      });
    }
  }

  /** Lists the schema references a model covers: its own, then its `deduplicate` entries'. */
  private listCoveredReferences(model: IDeclaredModel): readonly string[] {
    return model.reference === null
      ? model.duplicateReferences
      : [model.reference, ...model.duplicateReferences];
  }

  private locateConfigKey(
    keyTokens: readonly string[],
    context: IModelDeclarationContext,
  ): IDiagnosticLocation {
    return this.parts.keyPathService.locateConfigKey(context.configDocument, keyTokens);
  }
}
