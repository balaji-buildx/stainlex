import type { IResourceConfig } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';
import type { IOpenApiSchema } from '@stainlex/openapi';

import { reservedNamePrefix } from '../constants/reserved-resource-names.constant.js';
import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IModelDeclarationParts } from '../interfaces/i-model-declaration-parts.js';
import type { IModelDeclarationSource } from '../interfaces/i-model-declaration-source.js';

/** Where a bare model value such as `Account` points: `#/components/schemas/<value>`. */
const componentSchemasSegments = ['components', 'schemas'];

/** The first character of a JSONPath model value, `$.components.schemas.Account`. */
const jsonPathRoot = '$';

/**
 * The JMESPath syntax a schema-selecting query holds and a bare schema name does not need: a
 * sub-expression's `.`, an index or filter's `[`, or a pipe (`components.schemas.Account`).
 */
const jmesPathSyntaxPattern = /[.[|]/;

/**
 * Reads the declared models: every `resources.<r>.models` entry, at any depth of `subresources`,
 * then every `x-stainless-model` (F7, F8), with the schema each one names and the attributes its
 * declaration gives.
 *
 * @remarks
 * A model value is a reference (`#/components/schemas/Account`), a bare schema name (`Account`), a
 * JSONPath (`$…`) that must match exactly one schema (else `Model/NotFound`), or the object form.
 * A JMESPath query is valid in Stainless but not honoured yet: a value that names no component
 * schema and holds JMESPath syntax (`.`, `[` or `|`) is `Config/NotYetHonoured` (Error), and the
 * model is left out. How Stainless tells a JMESPath value from a bare name is UNCONFIRMED (D38,
 * erratum 33-R3). `type: alias` declares an alias, resolved by `ModelDefinitionService`.
 *
 * A `deduplicate` entry is a reference (`#/components/schemas/LegacyAccount`, or the pointer of an
 * inline copy) or a bare schema name, both UNCONFIRMED forms (ruling R9): the schema it names renders
 * as the model. A query entry, JSONPath (`$…`) or JMESPath, is `Config/NotYetHonoured` (Error), and
 * an entry that names no schema is `Model/NotFound` (Error); either is left out of the list. An
 * alias's `deduplicate` is `Config/NotYetHonoured` too, and is not read.
 *
 * Two declarations with one type name are `Model/DuplicateName` (the later is dropped); two models
 * of one schema, by its own reference or a `deduplicate` entry, are `Model/DuplicateDefinition`
 * (both kept, the first holding the schema's uses).
 * An `x-stainless-model` naming a model the config already declares adds nothing: the config wins.
 */
export class ModelDeclarationService {
  /**
   * @param parts - the pointer and JSONPath services, the type-reference service that follows each
   *   reference, the naming and schema-diagnostic services and the key-path writer.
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
        this.reportNotFound(source, 'is an alias that gives no to', context);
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
    const reference = this.resolveReference(source, context);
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
      duplicateReferences: this.resolveDuplicateReferences(source, context),
    };
  }

  /**
   * Turns each `deduplicate` entry into a canonical reference, in the order the entries are listed.
   *
   * @returns the references of the entries that name a schema: a reference as written, a bare name
   *   as its component schema. An alias's entry and a query entry are `Config/NotYetHonoured`, and an
   *   entry that names no schema `Model/NotFound`; none of them is returned.
   */
  private resolveDuplicateReferences(
    source: IModelDeclarationSource,
    context: IModelDeclarationContext,
  ): string[] {
    return (source.modelConfig.deduplicate ?? []).flatMap((entry) => {
      const unhonouredReason = this.findUnhonouredReason(entry, source, context);
      const reference = entry.startsWith('#')
        ? entry
        : `#${this.parts.specPointerService.format([...componentSchemasSegments, entry])}`;
      const schema =
        unhonouredReason === null
          ? this.parts.typeReferenceService.findSchema({ $ref: reference }, context)
          : null;
      if (schema !== null) {
        return [reference];
      }
      context.collector.add({
        code: unhonouredReason === null ? 'Model/NotFound' : 'Config/NotYetHonoured',
        severity: DiagnosticSeverity.error,
        message: `The model ${this.parts.modelNamingService.formatModelLink(source.resourcePath, source.configName)} lists ${entry} in deduplicate, which ${unhonouredReason ?? 'names no schema'}, so it is left out.`,
        location: source.location,
        target: null,
        fix: 'List the schema by its #/components/schemas reference, its bare name or the JSON pointer of the copy.',
      });
      return [];
    });
  }

  /**
   * Says why a `deduplicate` entry is not honoured yet: an alias's, because which schemas an alias
   * could cover is not documented (UNCONFIRMED), or a JSONPath or JMESPath query (ruling R9).
   *
   * @returns the reason, worded for the message, or `null` for an entry that is read.
   */
  private findUnhonouredReason(
    entry: string,
    source: IModelDeclarationSource,
    context: IModelDeclarationContext,
  ): string | null {
    if (source.modelConfig.type === 'alias') {
      return 'an alias does not take yet (F7)';
    }
    const isQuery =
      entry.startsWith(jsonPathRoot) ||
      (!entry.startsWith('#') && this.isJmesPathQuery(entry, context));
    return isQuery ? 'is a query that is not honoured yet (F7)' : null;
  }

  /**
   * Whether a model value is a JMESPath query: it names no component schema and holds JMESPath
   * syntax (`.`, `[` or `|`). How Stainless tells a query from a bare name is UNCONFIRMED (erratum
   * 33-R3).
   */
  private isJmesPathQuery(value: string, context: IModelDeclarationContext): boolean {
    const isComponentName = context.spec.document.components?.schemas?.[value] !== undefined;
    return !isComponentName && jmesPathSyntaxPattern.test(value);
  }

  /**
   * Turns a model's schema value into a canonical reference.
   *
   * @returns the reference, or `null` when there is no value, a JSONPath does not match exactly
   *   one schema (`Model/NotFound`), or the value is a JMESPath query (`Config/NotYetHonoured`).
   */
  private resolveReference(
    source: IModelDeclarationSource,
    context: IModelDeclarationContext,
  ): string | null {
    const value = source.modelConfig.openapi_uri;
    if (value === undefined) {
      this.reportNotFound(source, 'gives no openapi_uri', context);
      return null;
    }
    if (value.startsWith('#')) {
      return value;
    }
    if (!value.startsWith(jsonPathRoot)) {
      return this.resolveBareName(source, value, context);
    }
    const pointers = this.parts.transformTargetService.selectPointers(
      context.spec.bundledDocument,
      value,
    );
    if (pointers?.length !== 1) {
      const matched =
        pointers === null ? 'cannot be evaluated' : `matches ${String(pointers.length)} schemas`;
      this.reportNotFound(source, `${value} ${matched}, and must match exactly one`, context);
      return null;
    }
    return `#${pointers[0] ?? ''}`;
  }

  /**
   * Turns a bare schema name into its component schema reference, refusing a JMESPath query.
   *
   * @returns the reference, or `null` for a value that names no component schema and holds
   *   JMESPath syntax (`Config/NotYetHonoured`, Error).
   */
  private resolveBareName(
    source: IModelDeclarationSource,
    value: string,
    context: IModelDeclarationContext,
  ): string | null {
    if (!this.isJmesPathQuery(value, context)) {
      return `#${this.parts.specPointerService.format([...componentSchemasSegments, value])}`;
    }
    context.collector.add({
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.error,
      message: `The model ${this.parts.modelNamingService.formatModelLink(source.resourcePath, source.configName)} names its schema with the JMESPath query ${value}, which is not honoured yet (F7), so it is left out.`,
      location: source.location,
      target: null,
      fix: 'Name the schema with a #/components/schemas reference, a bare schema name or a JSONPath.',
    });
    return null;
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

  private reportNotFound(
    source: IModelDeclarationSource,
    problem: string,
    context: IModelDeclarationContext,
  ): void {
    context.collector.add({
      code: 'Model/NotFound',
      severity: DiagnosticSeverity.error,
      message: `The model ${this.parts.modelNamingService.formatModelLink(source.resourcePath, source.configName)} ${problem}, so it is left out.`,
      location: source.location,
      target: null,
      fix: 'Name exactly one schema: a #/components/schemas reference, a bare schema name or a JSONPath.',
    });
  }

  private locateConfigKey(
    keyTokens: readonly string[],
    context: IModelDeclarationContext,
  ): IDiagnosticLocation {
    return this.parts.keyPathService.locateConfigKey(context.configDocument, keyTokens);
  }
}
