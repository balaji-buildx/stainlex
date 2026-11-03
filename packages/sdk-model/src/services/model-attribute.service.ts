import type { IOpenApiSchema } from '@stainlex/openapi';

import type { IDeprecationModel } from '../interfaces/i-deprecation-model.js';
import type { IModelDeclarationSource } from '../interfaces/i-model-declaration-source.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { SchemaExtensionService } from './schema-extension.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';

/**
 * Reads the attributes a declared model's declaration and schema give it: its deprecation and the
 * targets it is not a named type in (F7, F8).
 *
 * @remarks
 * - Deprecation: the config's `deprecated`, a message or a per-language map, wins; else the schema's
 *   `deprecated: true`, with its `x-stainless-deprecation-message` or `''`. A message on a schema
 *   that is not deprecated is `Schema/DeprecationMessageWithoutDeprecation`, raised even when the
 *   config wins.
 * - Excluded targets: the config's `skip` and `only` and the schema's `x-stainless-skip`,
 *   `x-stainless-model-skip` and `x-stainless-model-only` give one inclusion, which
 *   `TargetAttributeService.resolveExcludedTargets` resolves as it does for a resource or method:
 *   `skip` wins over `only` (D47), in the config reference's language order with `node` read as
 *   `typescript`.
 */
export class ModelAttributeService {
  /**
   * @param targetAttributeService - resolves `skip`, `only` and `deprecated`, as resources and methods do.
   * @param schemaExtensionService - reads the schema's deprecation and target extensions.
   */
  constructor(
    private readonly targetAttributeService: TargetAttributeService,
    private readonly schemaExtensionService: SchemaExtensionService,
  ) {}

  /**
   * Reads a model's deprecation.
   *
   * @param source - the declaration, whose `deprecated` wins.
   * @param schema - the model's schema, or `null` for an alias.
   * @param schemaPointer - the schema's JSON pointer, where its findings are located.
   * @param context - the spec and the collector.
   * @returns the deprecation, or `null` when the model is not deprecated.
   */
  resolveDeprecation(
    source: IModelDeclarationSource,
    schema: IOpenApiSchema | null,
    schemaPointer: string,
    context: ISpecContext,
  ): IDeprecationModel | null {
    const schemaDeprecation = this.schemaExtensionService.readDeprecation(
      schema ?? undefined,
      schemaPointer,
      context,
    );
    return (
      this.targetAttributeService.resolveDeprecation(source.modelConfig.deprecated) ??
      schemaDeprecation
    );
  }

  /**
   * Resolves the targets a model is not a named type in.
   *
   * @param source - the declaration, with its `skip` and `only` and the location of
   *   `Unsupported/SkipAndOnly`.
   * @param schema - the model's schema, or `null` for an alias.
   * @param schemaPointer - the schema's JSON pointer, where its findings are located.
   * @param context - the spec and the collector.
   * @returns the targets, in the config reference's language order.
   */
  resolveExcludedTargets(
    source: IModelDeclarationSource,
    schema: IOpenApiSchema | null,
    schemaPointer: string,
    context: ISpecContext,
  ): string[] {
    const { targetAttributeService } = this;
    return targetAttributeService.resolveExcludedTargets(
      targetAttributeService.mergeInclusions(
        source.modelConfig,
        this.schemaExtensionService.readInclusion(schema ?? undefined, schemaPointer, context),
      ),
      [],
      () => {
        targetAttributeService.reportSkipAndOnly(source.location, context.collector);
      },
    );
  }
}
