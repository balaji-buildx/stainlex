import { isJsonArray, type JsonValue, languageNames } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { OpenApiSchemaNode } from '@stainlex/openapi';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IDeprecatableNode } from '../interfaces/i-deprecatable-node.js';
import type { IDeprecationModel } from '../interfaces/i-deprecation-model.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { ITargetInclusion } from '../interfaces/i-target-inclusion.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { NamingOverrideExtensionService } from './naming-override-extension.service.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';

/** The extensions that skip a schema's placement, each `true` or a language list. */
const skipExtensionNames = ['x-stainless-skip', 'x-stainless-model-skip'] as const;

/**
 * Reads the extensions any schema carries, wherever it sits (F7, F8, F21):
 * `x-stainless-typescript-use-array-suffix`, the deprecation of a schema or an operation, and the
 * targets a schema is excluded from.
 *
 * @remarks
 * - A deprecation is `deprecated: true`, with its `x-stainless-deprecation-message` or `''`. A
 *   message beside no `deprecated: true` is `Schema/DeprecationMessageWithoutDeprecation` (Warning)
 *   and ignored, at every placement that reads one: a declared model, a property, a union variant
 *   and an operation (ruling R24).
 * - `x-stainless-naming` is read, and handed to the type that carries it, by
 *   `NamingOverrideExtensionService`.
 * - `x-stainless-typescript-use-array-suffix` marks the object built from its schema, so as an
 *   array's item it is named its property's singular plus `Item` (Cloudflare's `Request.RequestItem`;
 *   erratum 33-R2, ruling R15). On another kind of schema nothing is named, so it changes nothing.
 *   On a declared model's schema its effect is UNCONFIRMED, and the extension scan reports it as
 *   not honoured there.
 * - The targets a schema is excluded from: `x-stainless-skip` and `x-stainless-model-skip` (`true` or
 *   a language list) and `x-stainless-model-only` (a language list), read on a declared model's
 *   schema, a property's and a union variant's. They resolve as a resource's `skip` and `only` do,
 *   in the config reference's language order with `node` read as `typescript`: `skip` wins over
 *   `only` (D47). A malformed extension is `Model/XStainlessInvalidSyntax` and ignored.
 */
export class SchemaExtensionService {
  /**
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   * @param targetAttributeService - resolves the targets a schema is excluded from.
   * @param namingOverrideExtensionService - reads a schema's naming overrides and hands them to the
   *   type that carries them.
   */
  constructor(
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly targetAttributeService: TargetAttributeService,
    private readonly namingOverrideExtensionService: NamingOverrideExtensionService,
  ) {}

  /**
   * Reads the target inclusion a schema's extensions give it.
   *
   * @param node - the schema as written, if there is one.
   * @param jsonPointer - where it is written; a malformed extension is reported under it.
   * @param context - the spec and the collector.
   * @returns its `skip`, from `x-stainless-skip` and `x-stainless-model-skip`, and its `only`, from
   *   `x-stainless-model-only`; a key the schema does not set stays unset.
   */
  readInclusion(
    node: OpenApiSchemaNode | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): ITargetInclusion {
    const schema = typeof node === 'object' ? node : undefined;
    const skips = skipExtensionNames.map((name) => {
      const skip = this.readSkipExtension(schema?.[name], name, jsonPointer, context);
      return skip === undefined ? {} : { skip };
    });
    const only = this.readOnlyExtension(
      schema?.['x-stainless-model-only'],
      `${jsonPointer}/x-stainless-model-only`,
      context,
    );
    return this.targetAttributeService.mergeInclusions(
      ...skips,
      only === undefined ? {} : { only },
    );
  }

  /**
   * Resolves the targets a property or union variant is excluded from by its schema's extensions.
   *
   * @param node - the property's or variant's schema as written.
   * @param jsonPointer - where it is written, which locates the findings.
   * @param context - the spec and the collector.
   * @returns the targets, in the config reference's order; `Unsupported/SkipAndOnly` (Warning) is
   *   raised once when the schema sets both.
   */
  resolveExcludedTargets(
    node: OpenApiSchemaNode | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): string[] {
    return this.targetAttributeService.resolveExcludedTargets(
      this.readInclusion(node, jsonPointer, context),
      [],
      () => {
        this.reportSkipAndOnly(jsonPointer, context);
      },
    );
  }

  /**
   * Reports a schema that sets both a skip and an only extension, once per pointer.
   *
   * @param jsonPointer - the schema's pointer.
   * @param context - the spec and the collector.
   */
  reportSkipAndOnly(jsonPointer: string, context: ISpecContext): void {
    this.schemaDiagnosticService.report(context, {
      code: 'Unsupported/SkipAndOnly',
      severity: DiagnosticSeverity.warning,
      message: 'This schema sets both skip and only, so only skip applies.',
      jsonPointer,
      fix: 'Remove only, or remove skip.',
    });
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

  /**
   * Reads the deprecation message of a schema or an operation.
   *
   * @param node - the schema or operation as written, if there is one.
   * @param jsonPointer - where it is written; a message with no `deprecated: true` is reported
   *   under `/x-stainless-deprecation-message` there.
   * @param context - the spec and the collector.
   * @returns the message, `''` for a deprecation without one, or `null` when it is not deprecated.
   */
  readDeprecationMessage(
    node: IDeprecatableNode | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): string | null {
    const message = node?.['x-stainless-deprecation-message'];
    const hasMessage = typeof message === 'string';
    if (node?.deprecated === true) {
      return hasMessage ? message : '';
    }
    if (hasMessage) {
      this.schemaDiagnosticService.report(context, {
        code: 'Schema/DeprecationMessageWithoutDeprecation',
        severity: DiagnosticSeverity.warning,
        message:
          'x-stainless-deprecation-message is set but deprecated is not true, so it is ignored.',
        jsonPointer: `${jsonPointer}/x-stainless-deprecation-message`,
        fix: 'Add deprecated: true, or remove the message.',
      });
    }
    return null;
  }

  /**
   * Reads the deprecation of a schema or an operation as the message every target shares.
   *
   * @param node - the schema or operation as written, if there is one.
   * @param jsonPointer - where it is written.
   * @param context - the spec and the collector.
   * @returns the deprecation, or `null` when it is not deprecated.
   */
  readDeprecation(
    node: IDeprecatableNode | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): IDeprecationModel | null {
    const message = this.readDeprecationMessage(node, jsonPointer, context);
    return message === null ? null : { defaultMessage: message, byTarget: [] };
  }

  /**
   * Hands a schema's extensions to the type built from it: its naming overrides, when that type
   * carries them, and the array suffix, when it is an object.
   *
   * @param type - the type built from the schema.
   * @param node - the schema as written; a `$ref` here names another schema's type.
   * @param jsonPointer - where the schema is written.
   * @param context - the schema context, whose `ownModelPointer` is a declared model's root.
   * @returns the type, with what the schema's extensions say about it.
   */
  applySchemaExtensions(
    type: TypeReference,
    node: OpenApiSchemaNode,
    jsonPointer: string,
    context: ISchemaContext,
  ): TypeReference {
    const named = this.namingOverrideExtensionService.applyNamingOverrides(
      type,
      node,
      jsonPointer,
      context,
    );
    const hasArraySuffix =
      typeof node === 'object' && node['x-stainless-typescript-use-array-suffix'] === true;
    return hasArraySuffix &&
      !this.namingOverrideExtensionService.isReference(node) &&
      named.kind === TypeReferenceKind.object
      ? { ...named, hasArraySuffix }
      : named;
  }

  /** Reads a `true`-or-language-list skip extension; `false` and an absent value are unset. */
  private readSkipExtension(
    value: JsonValue | undefined,
    name: string,
    schemaPointer: string,
    context: ISpecContext,
  ): boolean | readonly string[] | undefined {
    if (value === undefined || value === false) {
      return undefined;
    }
    if (value === true || this.isLanguageList(value)) {
      return value;
    }
    this.reportInvalidSyntax(
      `${schemaPointer}/${name}`,
      `${name} must be true or a list of languages`,
      context,
    );
    return undefined;
  }

  /** Reads a language-list `only` extension. */
  private readOnlyExtension(
    value: JsonValue | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): readonly string[] | undefined {
    if (value === undefined) {
      return undefined;
    }
    if (this.isLanguageList(value)) {
      return value;
    }
    this.reportInvalidSyntax(
      jsonPointer,
      'x-stainless-model-only must be a list of languages',
      context,
    );
    return undefined;
  }

  /** Whether an extension value, read from an untrusted spec, really is a list of known languages. */
  private isLanguageList(value: JsonValue): value is readonly string[] {
    return (
      isJsonArray(value) &&
      value.every((item) => typeof item === 'string' && languageNames.includes(item))
    );
  }
}
