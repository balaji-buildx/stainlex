import { isJsonArray, isJsonObject, type JsonValue, languageNames } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { OpenApiSchemaNode } from '@stainlex/openapi';

import { nodeTargetSynonyms } from '../constants/node-target-synonyms.constant.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IArrayTypeReference } from '../interfaces/i-array-type-reference.js';
import type { IDeprecatableNode } from '../interfaces/i-deprecatable-node.js';
import type { IDeprecationModel } from '../interfaces/i-deprecation-model.js';
import type { IEnumTypeReference } from '../interfaces/i-enum-type-reference.js';
import type { INamingOverrideModel } from '../interfaces/i-naming-override-model.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { ITargetInclusion } from '../interfaces/i-target-inclusion.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnionTypeReference } from '../interfaces/i-union-type-reference.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';

/** A name category of `x-stainless-naming`, such as `type_name`: a snake_case word, never a number. */
const nameCategoryPattern = /^[a-z][a-z0-9_]*$/;

/** The pointer of a `oneOf` or `anyOf` entry: a union variant, which carries what its type cannot. */
const unionVariantPointerPattern = /\/(?:oneOf|anyOf)\/\d+$/;

/** The extensions that skip a schema's placement, each `true` or a language list. */
const skipExtensionNames = ['x-stainless-skip', 'x-stainless-model-skip'] as const;

/**
 * Reads the extensions any schema carries, wherever it sits (F7, F8, F21): `x-stainless-naming`, the
 * per-language name overrides, `x-stainless-typescript-use-array-suffix`, the deprecation of a
 * schema or an operation, and the targets a schema is excluded from.
 *
 * @remarks
 * - A deprecation is `deprecated: true`, with its `x-stainless-deprecation-message` or `''`. A
 *   message beside no `deprecated: true` is `Schema/DeprecationMessageWithoutDeprecation` (Warning)
 *   and ignored, at every placement that reads one: a declared model, a property, a union variant
 *   and an operation (ruling R24).
 * - `x-stainless-naming` maps a language to a mapping of name category to name. A key that is not a
 *   language, a category that is not a snake_case name (the categories are UNCONFIRMED, D38), or a
 *   name that is not a string, is `OAS/ExtensionShapeInvalid` (Warning) and skipped; so no key is
 *   integer-like and the order is the spec's (P3). `node` is read as `typescript`.
 * - It is honoured on schemas only: component and property schemas, inline union variants and array
 *   `items`, as the extensions reference documents and the Anthropic spec uses it. No source places
 *   it on an operation, which the extension scan reports as `OAS/ExtensionMisplaced` (erratum 33-R1,
 *   ruling R14).
 * - Each schema's overrides have one carrier: the type built from it when that is an object, union,
 *   enum or array; else the union variant it is (a `$ref`, a constant or a scalar variant); else
 *   nothing, and they are `Config/NotYetHonoured`, never dropped (P1). The root of a declared
 *   model's type leaves them to the model. This single-carrier rule is UNCONFIRMED (D38): only
 *   where an override may stand is researched (Q14), not which type takes it.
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
   */
  constructor(
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly targetAttributeService: TargetAttributeService,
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
   * Reads a schema's `x-stainless-naming`.
   *
   * @param node - the schema, if there is one.
   * @param schemaPointer - the schema's pointer; its findings sit under `/x-stainless-naming`.
   * @param context - the spec and the collector.
   * @returns one override per language and category, in the order the spec writes them.
   */
  readNamingOverrides(
    node: OpenApiSchemaNode | undefined,
    schemaPointer: string,
    context: ISpecContext,
  ): INamingOverrideModel[] {
    const value = typeof node === 'object' ? node['x-stainless-naming'] : undefined;
    if (value === undefined || !isJsonObject(value)) {
      return [];
    }
    const jsonPointer = `${schemaPointer}/x-stainless-naming`;
    return Object.entries(value).flatMap(([language, names]) => {
      if (!languageNames.includes(language) || !isJsonObject(names)) {
        this.reportShape(
          `${jsonPointer}/${language}`,
          'a mapping of name category to name, under a known language',
          context,
        );
        return [];
      }
      return Object.entries(names).flatMap(([category, name]) => {
        if (typeof name !== 'string' || !nameCategoryPattern.test(category)) {
          this.reportShape(`${jsonPointer}/${language}/${category}`, 'a string', context);
          return [];
        }
        return [{ target: nodeTargetSynonyms[language] ?? language, category, name }];
      });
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
    const named = this.applyNamingOverrides(type, node, jsonPointer, context);
    const hasArraySuffix =
      typeof node === 'object' && node['x-stainless-typescript-use-array-suffix'] === true;
    return hasArraySuffix && !this.isReference(node) && named.kind === TypeReferenceKind.object
      ? { ...named, hasArraySuffix }
      : named;
  }

  /**
   * Hands a schema's naming overrides to the type built from it, when that type carries them.
   *
   * @param type - the type built from the schema.
   * @param node - the schema as written: a `$ref` here names another schema's type, so its own
   *   overrides never go to that type.
   * @param jsonPointer - where the schema is written.
   * @param context - the schema context, whose `ownModelPointer` is a declared model's root.
   * @returns the type, with the overrides after any it already carries; unchanged when the schema
   *   has none, is a declared model's root, or is a union variant that carries them itself. An
   *   override nothing carries is `Config/NotYetHonoured`: an Error when it names TypeScript, whose
   *   output it would change, else a Note.
   */
  private applyNamingOverrides(
    type: TypeReference,
    node: OpenApiSchemaNode,
    jsonPointer: string,
    context: ISchemaContext,
  ): TypeReference {
    const overrides = this.readNamingOverrides(node, jsonPointer, context);
    if (overrides.length === 0 || jsonPointer === context.ownModelPointer) {
      return type;
    }
    if (!this.isReference(node) && this.isCarrier(type)) {
      return { ...type, namingOverrides: [...type.namingOverrides, ...overrides] };
    }
    if (!unionVariantPointerPattern.test(jsonPointer)) {
      this.reportUncarried(overrides, jsonPointer, context);
    }
    // A union variant carries them, or `reportCollapsedVariantNamingOverrides` reports them.
    return type;
  }

  /**
   * Reads the naming overrides a union variant carries itself: its schema's, when its type cannot.
   *
   * @param type - the variant's type.
   * @param written - the variant's schema as written.
   * @param jsonPointer - where it is written.
   * @param context - the spec and the collector.
   * @returns the overrides, or none when its type carries them.
   */
  readVariantNamingOverrides(
    type: TypeReference,
    written: OpenApiSchemaNode,
    jsonPointer: string,
    context: ISpecContext,
  ): INamingOverrideModel[] {
    const isCarriedByType = !this.isReference(written) && this.isCarrier(type);
    return isCarriedByType ? [] : this.readNamingOverrides(written, jsonPointer, context);
  }

  /**
   * Reports the naming overrides of the one non-null entry a union collapses to: no union variant
   * is built to carry them, so they are reported unless the entry's own type carries them.
   *
   * @param type - the entry's type, which the collapsed union is.
   * @param written - the entry's schema as written.
   * @param jsonPointer - where it is written.
   * @param context - the spec and the collector.
   */
  reportCollapsedVariantNamingOverrides(
    type: TypeReference,
    written: OpenApiSchemaNode,
    jsonPointer: string,
    context: ISchemaContext,
  ): void {
    this.reportUncarried(
      this.readVariantNamingOverrides(type, written, jsonPointer, context),
      jsonPointer,
      context,
    );
  }

  /**
   * Reports a schema's naming overrides where nothing carries them: a request body read only for
   * its fields, whose params type is a name, not a type.
   *
   * @param node - the schema.
   * @param jsonPointer - where it is written.
   * @param context - the spec and the collector.
   */
  reportUncarriedNamingOverrides(
    node: OpenApiSchemaNode,
    jsonPointer: string,
    context: ISchemaContext,
  ): void {
    this.reportUncarried(
      this.readNamingOverrides(node, jsonPointer, context),
      jsonPointer,
      context,
    );
  }

  /** Whether a schema is a `$ref`, whose type is another schema's and never carries its overrides. */
  private isReference(node: OpenApiSchemaNode): boolean {
    return typeof node === 'object' && node.$ref !== undefined;
  }

  /** Whether a type is of a kind that carries naming overrides: an object, union, enum or array. */
  private isCarrier(
    type: TypeReference,
  ): type is IObjectTypeReference | IUnionTypeReference | IEnumTypeReference | IArrayTypeReference {
    return (
      type.kind === TypeReferenceKind.object ||
      type.kind === TypeReferenceKind.union ||
      type.kind === TypeReferenceKind.enum ||
      type.kind === TypeReferenceKind.array
    );
  }

  /**
   * Reports overrides that nothing carries: a schema whose type and position take no name (a scalar
   * property, say), or a union normalizer V1 merges away. None is reported when there are none.
   *
   * @param overrides - the overrides.
   * @param jsonPointer - the pointer of the schema they sit on; the finding is under it.
   * @param context - the spec and the collector.
   */
  reportUncarried(
    overrides: readonly INamingOverrideModel[],
    jsonPointer: string,
    context: ISchemaContext,
  ): void {
    if (overrides.length === 0) {
      return;
    }
    const written = overrides.find(({ target }) => context.generatedTargets.includes(target));
    this.schemaDiagnosticService.report(context, {
      code: 'Config/NotYetHonoured',
      severity: written === undefined ? DiagnosticSeverity.note : DiagnosticSeverity.error,
      message:
        written === undefined
          ? 'x-stainless-naming here is not honoured yet (F7): no type or union variant built from this schema takes a name, and no generated target reads these languages.'
          : `x-stainless-naming here is not honoured yet (F7): no type or union variant built from this schema takes a name, so the ${written.target} override would be lost.`,
      jsonPointer: `${jsonPointer}/x-stainless-naming`,
      fix: null,
    });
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

  /** Reports a misshapen part of the extension, which is skipped. */
  private reportShape(jsonPointer: string, expected: string, context: ISpecContext): void {
    this.schemaDiagnosticService.report(context, {
      code: 'OAS/ExtensionShapeInvalid',
      severity: DiagnosticSeverity.warning,
      message: `This extension value must be ${expected}, so it is ignored.`,
      jsonPointer,
      fix: null,
    });
  }
}
