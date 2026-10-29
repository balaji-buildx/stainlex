import type { IStainlessConfig } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { ISpecDocument, ReferenceResolverService } from '@stainlex/openapi';

import type { IConfigKeyOrder } from '../interfaces/i-config-key-order.js';
import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import type { IModelDefinition } from '../interfaces/i-model-definition.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** Where a bare model value such as `Account` points. */
const componentSchemasPrefix = '#/components/schemas/';

/**
 * Reads the models declared under `resources.<r>.models` and builds their definitions (F7).
 *
 * @remarks
 * M0 honours the string form of a model entry: a reference (`#/components/schemas/Account`) or a
 * bare schema name (`Account`). An object-form entry is skipped, because its keys are already
 * reported as not yet honoured. A JSONPath or JMESPath value is not supported yet and is read as a
 * bare name, so it is reported as `OAS/ReferenceNotFound` rather than ignored.
 */
export class ModelDefinitionService {
  /**
   * @param referenceResolverService - resolves each declared reference, reporting one that dangles.
   * @param modelNamingService - PascalCases each model's config name.
   * @param typeReferenceService - builds each model's properties.
   */
  constructor(
    private readonly referenceResolverService: ReferenceResolverService,
    private readonly modelNamingService: ModelNamingService,
    private readonly typeReferenceService: TypeReferenceService,
  ) {}

  /**
   * Resolves every declared model's schema.
   *
   * @param config - the validated config.
   * @param keyOrder - the config's key order: resources, then each resource's models.
   * @param spec - the spec the references point into.
   * @param collector - receives `OAS/ReferenceNotFound` for a model whose schema is missing.
   * @returns the declared models in source order, without those whose reference dangles.
   */
  resolveDeclaredModels(
    config: IStainlessConfig,
    keyOrder: IConfigKeyOrder,
    spec: ISpecDocument,
    collector: DiagnosticCollector,
  ): IDeclaredModel[] {
    return keyOrder.listChildNames(['resources']).flatMap((resourceName) =>
      keyOrder.listChildNames(['resources', resourceName, 'models']).flatMap((modelName) => {
        const value = config.resources?.[resourceName]?.models?.[modelName];
        if (typeof value !== 'string') {
          return [];
        }
        const reference = this.toReference(value);
        const schema = this.referenceResolverService.resolve(spec, reference, collector);
        const name = this.modelNamingService.resolveTypeName(modelName);
        return schema === null ? [] : [{ name, reference, schema }];
      }),
    );
  }

  /**
   * Builds the definition of each declared model.
   *
   * @param declaredModels - the models `resolveDeclaredModels` returned.
   * @param context - the schema context, whose declared models make one model's use of another a
   *   model reference.
   * @returns one definition per declared model, in the same order.
   */
  buildModelDefinitions(
    declaredModels: readonly IDeclaredModel[],
    context: ISchemaContext,
  ): IModelDefinition[] {
    return declaredModels.map((declaredModel) => ({
      name: declaredModel.name,
      properties: this.typeReferenceService.buildProperties(declaredModel.schema, context),
      description: declaredModel.schema.description ?? null,
    }));
  }

  /**
   * Writes a model value as a canonical reference, escaping a bare name as a JSON pointer segment.
   */
  private toReference(value: string): string {
    if (value.startsWith('#')) {
      return value;
    }
    return `${componentSchemasPrefix}${value.replaceAll('~', '~0').replaceAll('/', '~1')}`;
  }
}
