import { type IModelConfig, isJsonArray, type JsonValue, languageNames } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiSchema } from '@stainlex/openapi';

import { nodeTargetSynonyms } from '../constants/node-target-synonyms.constant.js';
import type { IDeprecationModel } from '../interfaces/i-deprecation-model.js';
import type { IModelDeclarationSource } from '../interfaces/i-model-declaration-source.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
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
 * - Excluded targets: `skip` (`true` is every target), `only` (every other target), and the schema's
 *   `x-stainless-skip`, `x-stainless-model-skip` and `x-stainless-model-only` read the same way, in
 *   the config reference's language order with `node` read as `typescript`. A malformed extension
 *   is `Model/XStainlessInvalidSyntax` and ignored.
 */
export class ModelAttributeService {
  /**
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   * @param targetAttributeService - reads `skip`, `only` and `deprecated`, as resources and methods do.
   * @param schemaExtensionService - reads the schema's deprecation.
   */
  constructor(
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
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
   * @param modelConfig - the declaration, with its `skip` and `only`.
   * @param schema - the model's schema, or `null` for an alias.
   * @param schemaPointer - the schema's JSON pointer, where its findings are located.
   * @param context - the spec and the collector.
   * @returns the targets, in the config reference's language order.
   */
  resolveExcludedTargets(
    modelConfig: IModelConfig,
    schema: IOpenApiSchema | null,
    schemaPointer: string,
    context: ISpecContext,
  ): string[] {
    const { targetAttributeService } = this;
    const excluded = [
      ...targetAttributeService.readSkip(modelConfig.skip),
      ...targetAttributeService.readOnly(modelConfig.only),
      ...this.readSkipExtension(schema, 'x-stainless-skip', schemaPointer, context),
      ...this.readSkipExtension(schema, 'x-stainless-model-skip', schemaPointer, context),
      ...this.readModelOnly(schema, schemaPointer, context),
    ].map((language) => nodeTargetSynonyms[language] ?? language);
    return targetAttributeService.listTargets().filter((target) => excluded.includes(target));
  }

  /**
   * Reports a malformed `x-stainless-*` model extension, which is ignored.
   *
   * @param jsonPointer - the extension's pointer.
   * @param problem - what is wrong, as a sentence opening.
   * @param context - the spec and the collector.
   */
  reportInvalidSyntax(jsonPointer: string, problem: string, context: ISpecContext): void {
    this.schemaDiagnosticService.report(context, {
      code: 'Model/XStainlessInvalidSyntax',
      severity: DiagnosticSeverity.warning,
      message: `${problem}, so it is ignored.`,
      jsonPointer,
      fix: null,
    });
  }

  /** Reads a `true`-or-language-list extension of the model's schema. */
  private readSkipExtension(
    schema: IOpenApiSchema | null,
    name: 'x-stainless-skip' | 'x-stainless-model-skip',
    schemaPointer: string,
    context: ISpecContext,
  ): readonly string[] {
    const value = schema?.[name];
    if (value === undefined || value === false) {
      return [];
    }
    if (value === true || this.isLanguageList(value)) {
      return this.targetAttributeService.readSkip(value);
    }
    this.reportInvalidSyntax(
      `${schemaPointer}/${name}`,
      `${name} must be true or a list of languages`,
      context,
    );
    return [];
  }

  /** Reads the schema's `x-stainless-model-only`. */
  private readModelOnly(
    schema: IOpenApiSchema | null,
    schemaPointer: string,
    context: ISpecContext,
  ): readonly string[] {
    const value = schema?.['x-stainless-model-only'];
    if (value === undefined) {
      return [];
    }
    if (this.isLanguageList(value)) {
      return this.targetAttributeService.readOnly(value);
    }
    this.reportInvalidSyntax(
      `${schemaPointer}/x-stainless-model-only`,
      'x-stainless-model-only must be a list of languages',
      context,
    );
    return [];
  }

  /** Whether an extension value, read from an untrusted spec, really is a list of known languages. */
  private isLanguageList(value: JsonValue): value is readonly string[] {
    return (
      isJsonArray(value) &&
      value.every((item) => typeof item === 'string' && languageNames.includes(item))
    );
  }
}
