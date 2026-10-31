import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';
import type { IOpenApiModelExtension, IOpenApiSchema } from '@stainlex/openapi';

import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IModelDeclarationParts } from '../interfaces/i-model-declaration-parts.js';
import type { IModelDeclarationSource } from '../interfaces/i-model-declaration-source.js';

/** Where a bare model value such as `Account` points: `#/components/schemas/<value>`. */
const componentSchemasSegments = ['components', 'schemas'];

/** The first character of a JSONPath model value, `$.components.schemas.Account`. */
const jsonPathRoot = '$';

/** An `x-stainless-model` path: `<resource>.<model>`, the resource possibly `$shared`. */
const modelPathPattern = /^([^.\s]+)\.([^.\s]+)$/;

/**
 * Reads the declared models: every `resources.<r>.models` entry, then every `x-stainless-model`
 * (F7, F8), with the schema each one names and the attributes its declaration gives.
 *
 * @remarks
 * A model value is a reference (`#/components/schemas/Account`), a bare schema name (`Account`), a
 * JSONPath (`$…`) that must match exactly one schema (else `Model/NotFound`), or the object form.
 * A JMESPath value is not told apart from a bare name, so it is reported as `OAS/ReferenceNotFound`
 * rather than ignored. `type: alias` declares an alias, resolved by `ModelDefinitionService`.
 *
 * Two declarations with one type name are `Model/DuplicateName` (the later is dropped); two models
 * of one schema are `Model/DuplicateDefinition` (both kept, the first holding the schema's uses).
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
    const specModels = this.listSpecSources(context, configModels).flatMap((source) =>
      this.declare(source, context),
    );
    return this.dropDuplicates([...configModels, ...specModels], context);
  }

  /** Lists the `resources.<r>.models` entries in source order, `$shared` included. */
  private listConfigSources(context: IModelDeclarationContext): IModelDeclarationSource[] {
    const { config, keyOrder } = context;
    return keyOrder.listChildNames(['resources']).flatMap((resourceName) =>
      keyOrder.listChildNames(['resources', resourceName, 'models']).flatMap((configName) => {
        const value = config.resources?.[resourceName]?.models?.[configName];
        if (value === undefined) {
          return [];
        }
        const keyTokens = ['resources', resourceName, 'models', configName];
        return [
          {
            resourceName,
            configName,
            modelConfig: typeof value === 'string' ? { openapi_uri: value } : value,
            location: this.locateConfigKey(keyTokens, context),
          },
        ];
      }),
    );
  }

  /**
   * Lists the component schemas that declare themselves a model with `x-stainless-model`, in spec
   * order, leaving out those the config already declares under the same name.
   */
  private listSpecSources(
    context: IModelDeclarationContext,
    configModels: readonly IDeclaredModel[],
  ): IModelDeclarationSource[] {
    const schemas = context.spec.document.components?.schemas ?? {};
    return Object.entries(schemas).flatMap(([schemaName, schema]) => {
      const source = this.readModelExtension(schemaName, schema, context);
      const isDeclared = configModels.some(
        ({ resourceName, configName }) =>
          resourceName === source?.resourceName && configName === source.configName,
      );
      return source === null || isDeclared ? [] : [source];
    });
  }

  /**
   * Reads one schema's `x-stainless-model`.
   *
   * @returns the declaration, or `null` when the schema has none or it is malformed
   *   (`Model/XStainlessInvalidSyntax`) or names a resource the config lacks
   *   (`Model/XStainlessInvalid`).
   */
  private readModelExtension(
    schemaName: string,
    schema: IOpenApiSchema,
    context: IModelDeclarationContext,
  ): IModelDeclarationSource | null {
    const extension = schema['x-stainless-model'];
    if (extension === undefined) {
      return null;
    }
    const segments = [...componentSchemasSegments, schemaName];
    const jsonPointer = this.parts.specPointerService.format([...segments, 'x-stainless-model']);
    const { path, ...modelConfig }: IOpenApiModelExtension =
      typeof extension === 'string' ? { path: extension } : extension;
    const modelPath = this.parseModelPath(path);
    if (modelPath === null) {
      this.parts.modelAttributeService.reportInvalidSyntax(
        jsonPointer,
        'x-stainless-model must be "<resource>.<model>", or an object with that path',
        context,
      );
      return null;
    }
    const [resourceName, configName] = modelPath;
    if (!this.isDeclarableResource(resourceName, jsonPointer, context)) {
      return null;
    }
    return {
      resourceName,
      configName,
      modelConfig: {
        ...modelConfig,
        openapi_uri: `#${this.parts.specPointerService.format(segments)}`,
      },
      location: this.parts.specPointerService.locateNode(context.spec.positions, jsonPointer),
    };
  }

  /** Splits an `x-stainless-model` path into its resource and model names, or `null` if malformed. */
  private parseModelPath(path: string | undefined): [string, string] | null {
    const match = path === undefined ? null : modelPathPattern.exec(path);
    const [, resourceName, configName] = match ?? [];
    return resourceName === undefined || configName === undefined
      ? null
      : [resourceName, configName];
  }

  /**
   * Whether a model may be declared under a resource: one the config has, or `$shared`; another is
   * `Model/XStainlessInvalid`.
   */
  private isDeclarableResource(
    resourceName: string,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): boolean {
    const isDeclarable =
      resourceName === '$shared' ||
      context.keyOrder.listChildNames(['resources']).includes(resourceName);
    if (!isDeclarable) {
      this.parts.schemaDiagnosticService.report(context, {
        code: 'Model/XStainlessInvalid',
        severity: DiagnosticSeverity.error,
        message: `x-stainless-model names the resource ${resourceName}, which the config does not have.`,
        jsonPointer,
        fix: `Add ${resourceName} under resources, or name a resource the config has.`,
      });
    }
    return isDeclarable;
  }

  /**
   * Resolves one declaration into a declared model.
   *
   * @returns the model, or nothing when its schema cannot be found.
   */
  private declare(
    source: IModelDeclarationSource,
    context: IModelDeclarationContext,
  ): IDeclaredModel[] {
    const { modelConfig } = source;
    const isAlias = modelConfig.type === 'alias';
    const reference = isAlias ? null : this.resolveReference(source, context);
    const schema =
      reference === null
        ? null
        : this.parts.typeReferenceService.resolveSchema({ $ref: reference }, context);
    if (!isAlias && schema === null) {
      return [];
    }
    return [
      {
        ...this.readAttributes(source, schema, reference, context),
        name: this.parts.modelNamingService.resolveTypeName(source.configName, context.casing),
        configName: source.configName,
        resourceName: source.resourceName,
        reference,
        schema,
        aliasTarget: isAlias ? (modelConfig.to ?? null) : null,
        location: source.location,
      },
    ];
  }

  /** Reads the attributes a declaration and its schema give a model. */
  private readAttributes(
    source: IModelDeclarationSource,
    schema: IOpenApiSchema | null,
    reference: string | null,
    context: IModelDeclarationContext,
  ): Pick<IDeclaredModel, 'paramsModelTarget' | 'deprecation' | 'excludedTargets' | 'isForced'> {
    const { modelAttributeService, schemaDiagnosticService } = this.parts;
    const { modelConfig } = source;
    const schemaPointer =
      reference === null ? '' : schemaDiagnosticService.toSchemaPointer(reference);
    return {
      paramsModelTarget: modelConfig.param_model ?? null,
      deprecation: modelAttributeService.resolveDeprecation(source, schema, schemaPointer, context),
      excludedTargets: modelAttributeService.resolveExcludedTargets(
        modelConfig,
        schema,
        schemaPointer,
        context,
      ),
      isForced: modelConfig.force_generation === true,
    };
  }

  /**
   * Turns a model's schema value into a canonical reference.
   *
   * @returns the reference, or `null` when there is no value or a JSONPath does not match exactly
   *   one schema (`Model/NotFound`).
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
      return `#${this.parts.specPointerService.format([...componentSchemasSegments, value])}`;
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
          message: `The model ${model.resourceName}.${model.configName} is named ${model.name}, as ${sameName.resourceName}.${sameName.configName} already is, so it is left out.`,
          location: model.location,
          target: null,
          fix: 'Give one of the two models another name.',
        });
      }
    }
    return kept;
  }

  /** Reports a model whose schema, by reference or by shape, an earlier model already names. */
  private reportSharedSchema(
    model: IDeclaredModel,
    earlierModels: readonly IDeclaredModel[],
    context: IModelDeclarationContext,
  ): void {
    const { typeReferenceService } = this.parts;
    const shape =
      model.schema === null ? null : typeReferenceService.fingerprintSchema(model.schema);
    const earlier = earlierModels.find(
      (candidate) =>
        candidate.schema !== null &&
        (candidate.reference === model.reference ||
          typeReferenceService.fingerprintSchema(candidate.schema) === shape),
    );
    if (shape !== null && earlier !== undefined) {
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

  private reportNotFound(
    source: IModelDeclarationSource,
    problem: string,
    context: IModelDeclarationContext,
  ): void {
    context.collector.add({
      code: 'Model/NotFound',
      severity: DiagnosticSeverity.error,
      message: `The model ${source.resourceName}.${source.configName} ${problem}, so it is left out.`,
      location: source.location,
      target: null,
      fix: 'Name exactly one schema: a #/components/schemas reference, a bare schema name or a JSONPath.',
    });
  }

  private locateConfigKey(
    keyTokens: readonly string[],
    context: IModelDeclarationContext,
  ): IDiagnosticLocation {
    return {
      spec: null,
      config: context.configDocument.positions.positionOf(
        this.parts.keyPathService.format(keyTokens),
      ),
    };
  }
}
