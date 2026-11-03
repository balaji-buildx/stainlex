import { isJsonObject, type ITargetsConfig, languageNames } from '@stainlex/config';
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
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnionTypeReference } from '../interfaces/i-union-type-reference.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/** A name category of `x-stainless-naming`, such as `type_name`: a snake_case word, never a number. */
const nameCategoryPattern = /^[a-z][a-z0-9_]*$/;

/** The pointer of a `oneOf` or `anyOf` entry: a union variant, which carries what its type cannot. */
const unionVariantPointerPattern = /\/(?:oneOf|anyOf)\/\d+$/;

/** The target whose overrides would change generated output in phase 1: the one with a writer. */
const writtenTarget: keyof ITargetsConfig = 'typescript';

/**
 * Reads the extensions any schema carries, wherever it sits (F7, F8, F21): `x-stainless-naming`, the
 * per-language name overrides, `x-stainless-typescript-use-array-suffix` and the deprecation of a
 * schema or an operation.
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
 *   model's type leaves them to the model.
 * - `x-stainless-typescript-use-array-suffix` marks the object built from its schema, so as an
 *   array's item it is named its property's singular plus `Item` (Cloudflare's `Request.RequestItem`;
 *   erratum 33-R2, ruling R15). On another kind of schema nothing is named, so it changes nothing.
 *   On a declared model's schema its effect is UNCONFIRMED, and the extension scan reports it as
 *   not honoured there.
 */
export class SchemaExtensionService {
  /**
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   */
  constructor(private readonly schemaDiagnosticService: SchemaDiagnosticService) {}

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
    context: ISpecContext,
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
    context: ISpecContext,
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
    context: ISpecContext,
  ): void {
    if (overrides.length === 0) {
      return;
    }
    const isWritten = overrides.some(({ target }) => target === writtenTarget);
    this.schemaDiagnosticService.report(context, {
      code: 'Config/NotYetHonoured',
      severity: isWritten ? DiagnosticSeverity.error : DiagnosticSeverity.note,
      message: isWritten
        ? 'x-stainless-naming here is not honoured yet (F7): no type or union variant built from this schema takes a name, so the typescript override would be lost.'
        : 'x-stainless-naming here is not honoured yet (F7): no type or union variant built from this schema takes a name, and no generated target reads these languages.',
      jsonPointer: `${jsonPointer}/x-stainless-naming`,
      fix: null,
    });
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
