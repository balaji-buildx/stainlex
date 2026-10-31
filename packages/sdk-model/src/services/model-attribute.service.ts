import { languageNames, type IModelConfig } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiSchema } from '@stainlex/openapi';

import type { IModelDeclarationSource } from '../interfaces/i-model-declaration-source.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/** The language `node` is a spelling of, as targets go (M1a model plan: `node` is `typescript`). */
const nodeTargetSynonyms: Readonly<Record<string, string>> = { node: 'typescript' };

/**
 * Reads the attributes a declared model's declaration and schema give it: its deprecation and the
 * targets it is not a named type in (F7, F8).
 *
 * @remarks
 * - Deprecation: the config's `deprecated` message wins; else the schema's `deprecated: true`, with
 *   its `x-stainless-deprecation-message` or `''`. A message on a schema that is not deprecated is
 *   `Schema/DeprecationMessageWithoutDeprecation`. A per-language `deprecated` map is not honoured
 *   yet, so it is `Config/NotYetHonoured` rather than dropped.
 * - Excluded targets: `skip` (`true` is every target), `only` (every other target), and the schema's
 *   `x-stainless-skip`, `x-stainless-model-skip` and `x-stainless-model-only` read the same way, in
 *   the config reference's language order with `node` read as `typescript`. A malformed extension
 *   is `Model/XStainlessInvalidSyntax` and ignored.
 */
export class ModelAttributeService {
  /**
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   */
  constructor(private readonly schemaDiagnosticService: SchemaDiagnosticService) {}

  /**
   * Reads a model's deprecation.
   *
   * @param source - the declaration, whose `deprecated` wins.
   * @param schema - the model's schema, or `null` for an alias.
   * @param schemaPointer - the schema's JSON pointer, where its findings are located.
   * @param context - the spec and the collector.
   * @returns the message, `''` for a deprecation without one, or `null` when not deprecated.
   */
  resolveDeprecation(
    source: IModelDeclarationSource,
    schema: IOpenApiSchema | null,
    schemaPointer: string,
    context: ISpecContext,
  ): string | null {
    const configured = source.modelConfig.deprecated;
    if (typeof configured === 'object') {
      context.collector.add({
        code: 'Config/NotYetHonoured',
        severity: DiagnosticSeverity.error,
        message: `The deprecated map of model ${source.resourceName}.${source.configName} is not honoured yet (F7); only a message string is.`,
        location: source.location,
        target: null,
        fix: 'Write one deprecation message for every language.',
      });
    }
    const schemaDeprecation =
      schema === null ? null : this.resolveSchemaDeprecation(schema, schemaPointer, context);
    return typeof configured === 'string' ? configured : schemaDeprecation;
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
    const excluded = [
      ...this.readSkip(modelConfig.skip),
      ...this.readOnly(modelConfig.only),
      ...this.readSkipExtension(schema, 'x-stainless-skip', schemaPointer, context),
      ...this.readSkipExtension(schema, 'x-stainless-model-skip', schemaPointer, context),
      ...this.readModelOnly(schema, schemaPointer, context),
    ].map((language) => nodeTargetSynonyms[language] ?? language);
    return this.listTargets().filter((target) => excluded.includes(target));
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

  /** Reads the schema's own `deprecated` and `x-stainless-deprecation-message`. */
  private resolveSchemaDeprecation(
    schema: IOpenApiSchema,
    schemaPointer: string,
    context: ISpecContext,
  ): string | null {
    const message = schema['x-stainless-deprecation-message'];
    const hasMessage = typeof message === 'string';
    if (schema.deprecated === true) {
      return hasMessage ? message : '';
    }
    if (hasMessage) {
      this.schemaDiagnosticService.report(context, {
        code: 'Schema/DeprecationMessageWithoutDeprecation',
        severity: DiagnosticSeverity.warning,
        message:
          'x-stainless-deprecation-message is set but the schema is not deprecated, so it is ignored.',
        jsonPointer: `${schemaPointer}/x-stainless-deprecation-message`,
        fix: 'Add deprecated: true to the schema, or remove the message.',
      });
    }
    return null;
  }

  /** Every target a language list can name, in reference order, `node` folded into `typescript`. */
  private listTargets(): string[] {
    return languageNames.filter((language) => nodeTargetSynonyms[language] === undefined);
  }

  /** Reads a `skip`: `true` is every target, a list those languages. */
  private readSkip(skip: boolean | readonly string[] | undefined): readonly string[] {
    if (skip === true) {
      return this.listTargets();
    }
    return skip === undefined || skip === false ? [] : skip;
  }

  /** Reads an `only`: every target but the listed languages, or none when it is absent. */
  private readOnly(only: readonly string[] | undefined): readonly string[] {
    if (only === undefined) {
      return [];
    }
    const kept = only.map((language) => nodeTargetSynonyms[language] ?? language);
    return this.listTargets().filter((target) => !kept.includes(target));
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
      return this.readSkip(value);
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
      return this.readOnly(value);
    }
    this.reportInvalidSyntax(
      `${schemaPointer}/x-stainless-model-only`,
      'x-stainless-model-only must be a list of languages',
      context,
    );
    return [];
  }

  /** Whether an extension value, read from an untrusted spec, really is a list of known languages. */
  private isLanguageList(value: boolean | readonly string[]): value is readonly string[] {
    return Array.isArray(value) && value.every((item) => languageNames.includes(String(item)));
  }
}
