import type { IStainlessConfig } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import type { IConfigKeyOrder } from '../interfaces/i-config-key-order.js';
import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import type { IModelDefinition } from '../interfaces/i-model-definition.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** Where a bare model value such as `Account` points: `#/components/schemas/<value>`. */
const componentSchemasSegments = ['components', 'schemas'];

/**
 * Reads the models declared under `resources.<r>.models` and builds their definitions (F7).
 *
 * @remarks
 * M0 honours the string form of a model entry: a reference (`#/components/schemas/Account`) or a
 * bare schema name (`Account`). An object-form entry is skipped, because its keys are already
 * reported as not yet honoured. A JSONPath or JMESPath value is not supported yet and is read as a
 * bare name, so it is reported as `OAS/ReferenceNotFound` rather than ignored.
 *
 * A declared schema that is itself a bare `$ref` (an alias) is followed to the end of its chain, so
 * the model is defined from the schema that has the content.
 */
export class ModelDefinitionService {
  /**
   * @param specPointerService - escapes a bare model name into a schema reference.
   * @param modelNamingService - PascalCases each model's config name.
   * @param typeReferenceService - follows each declared reference chain and builds the properties.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly modelNamingService: ModelNamingService,
    private readonly typeReferenceService: TypeReferenceService,
  ) {}

  /**
   * Resolves every declared model's schema.
   *
   * @param config - the validated config.
   * @param keyOrder - the config's key order: resources, then each resource's models.
   * @param context - the spec the references point into, and the collector that receives
   *   `OAS/ReferenceNotFound` for a model whose schema, or a later hop of its chain, is missing.
   * @returns the declared models in source order, each with the resource that declares it, without
   *   those whose reference chain dangles.
   */
  resolveDeclaredModels(
    config: IStainlessConfig,
    keyOrder: IConfigKeyOrder,
    context: ISpecContext,
  ): IDeclaredModel[] {
    return keyOrder.listChildNames(['resources']).flatMap((resourceName) =>
      keyOrder.listChildNames(['resources', resourceName, 'models']).flatMap((modelName) => {
        const value = config.resources?.[resourceName]?.models?.[modelName];
        if (typeof value !== 'string') {
          return [];
        }
        const reference = this.toReference(value);
        const schema = this.typeReferenceService.resolveSchema({ $ref: reference }, context);
        const name = this.modelNamingService.resolveTypeName(modelName);
        return schema === null ? [] : [{ name, resourceName, reference, schema }];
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
    return declaredModels.map((declaredModel) => {
      const { properties, additionalProperties, composedModels } =
        this.typeReferenceService.buildObject(
          declaredModel.schema,
          context,
          this.specPointerService.parse(declaredModel.reference.slice('#'.length)) ?? [],
        );
      return {
        name: declaredModel.name,
        resourceName: declaredModel.resourceName,
        properties,
        additionalProperties,
        composedModels,
        description: declaredModel.schema.description ?? null,
      };
    });
  }

  /**
   * Writes a model value as a canonical reference, escaping a bare name as a JSON pointer segment.
   */
  private toReference(value: string): string {
    if (value.startsWith('#')) {
      return value;
    }
    return `#${this.specPointerService.format([...componentSchemasSegments, value])}`;
  }
}
