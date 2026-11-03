import { type IJsonObject, isJsonObject, type JsonValue } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiParameter, IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import { paginationPurposes } from '../constants/pagination-purposes.constant.js';
import type { IExtensionChoiceRule } from '../interfaces/i-extension-choice-rule.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { ITerraformPropertyModel } from '../interfaces/i-terraform-property-model.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { SchemaExtensionService } from './schema-extension.service.js';

/** The values `x-stainless-terraform-configurability` takes, and its code for any other (F29). */
const configurabilityRule: IExtensionChoiceRule = {
  choices: ['required', 'optional', 'computed', 'computed_optional'],
  code: 'Terraform/XStainlessConfigurabilityInvalid',
};

/** The values `x-stainless-collection-type` takes, and its code for any other (F29). */
const collectionTypeRule: IExtensionChoiceRule = {
  choices: ['list', 'set'],
  code: 'Terraform/XStainlessCollectionInvalid',
};

/** The configurabilities `x-stainless-terraform-always-send` may be set beside (F29). */
const computedConfigurabilities: readonly string[] = ['computed', 'computed_optional'];

/**
 * Reads the extensions a property's (or a parameter's) schema hands to the SDK model for a later
 * feature to act on (F8, D31): its pagination purpose (F13) and its Terraform attribute (F29); and a
 * property's deprecation and excluded targets.
 *
 * @remarks
 * - A property's deprecation is read from the schema as written, so a `$ref` property is not
 *   deprecated by the model it names; `SchemaExtensionService` reads it.
 * - `x-stainless-pagination-property` is read for its `purpose`; one without a documented `purpose`
 *   is `OAS/ExtensionShapeInvalid` (Warning). Its other keys belong to F13 and are reported as
 *   `Config/NotYetHonoured` (Note: nothing paginates before F13).
 * - A configurability that is not one of the four, or a collection type that is not `list` or
 *   `set`, is `Terraform/XStainlessConfigurabilityInvalid` or `Terraform/XStainlessCollectionInvalid`
 *   (Warning) and ignored.
 * - `x-stainless-terraform-always-send` that is not a boolean, or sits beside a configurability that
 *   is `required` or `optional`, is `Terraform/XStainlessAlwaysSendInvalid` (Warning) and ignored.
 *   Beside no configurability it is kept: Terraform infers one, possibly computed (UNCONFIRMED, D38).
 */
export class PropertyExtensionService {
  /**
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   * @param schemaExtensionService - reads a property's deprecation.
   */
  constructor(
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly schemaExtensionService: SchemaExtensionService,
  ) {}

  /**
   * Reads a property schema's carried extensions.
   *
   * @param node - the property's schema.
   * @param jsonPointer - the schema's pointer, where its findings are located.
   * @param context - the spec and the collector.
   * @returns its pagination purpose, deprecation, excluded targets and Terraform attribute.
   */
  readPropertyExtensions(
    node: OpenApiSchemaNode,
    jsonPointer: string,
    context: ISpecContext,
  ): Pick<IPropertyModel, 'paginationPurpose' | 'deprecation' | 'excludedTargets' | 'terraform'> {
    return {
      paginationPurpose: this.readPaginationPurpose(node, jsonPointer, context),
      deprecation: this.schemaExtensionService.readDeprecation(
        typeof node === 'boolean' ? undefined : node,
        jsonPointer,
        context,
      ),
      excludedTargets: this.schemaExtensionService.resolveExcludedTargets(
        node,
        jsonPointer,
        context,
      ),
      terraform: typeof node === 'boolean' ? null : this.readTerraform(node, jsonPointer, context),
    };
  }

  /**
   * Reads a schema's `x-stainless-pagination-property` purpose.
   *
   * @param node - the schema, if there is one.
   * @param jsonPointer - the schema's pointer.
   * @param context - the spec and the collector.
   * @returns the purpose, or `null` when the schema has none.
   */
  readPaginationPurpose(
    node: OpenApiSchemaNode | undefined,
    jsonPointer: string,
    context: ISpecContext,
  ): string | null {
    const value = typeof node === 'object' ? node['x-stainless-pagination-property'] : undefined;
    if (value === undefined || !isJsonObject(value)) {
      return null;
    }
    const extensionPointer = `${jsonPointer}/x-stainless-pagination-property`;
    this.reportUnreadPaginationKeys(value, extensionPointer, context);
    const { purpose } = value;
    if (typeof purpose === 'string' && paginationPurposes.includes(purpose)) {
      return purpose;
    }
    this.schemaDiagnosticService.report(context, {
      code: 'OAS/ExtensionShapeInvalid',
      severity: DiagnosticSeverity.warning,
      message: 'x-stainless-pagination-property must name a documented purpose, so it is ignored.',
      jsonPointer: purpose === undefined ? extensionPointer : `${extensionPointer}/purpose`,
      fix: `Use one of: ${paginationPurposes.join(', ')}.`,
    });
    return null;
  }

  /**
   * Reads the fields a path, query, header or cookie parameter carries for F19 and F13: its
   * schema's `default`, whether `x-stainless-useDefault` sends it, and its schema's pagination
   * purpose, each from the schema itself or else from the schema its `$ref` chain ends at.
   *
   * @param parameter - the parameter.
   * @param resolved - the schema its schema's `$ref` chain ends at, or `null`.
   * @param schemaPointer - where the parameter's own schema is written.
   * @param context - the spec and the collector.
   * @returns the parameter's carried fields.
   */
  readParameterExtensions(
    parameter: IOpenApiParameter,
    resolved: IOpenApiSchema | null,
    schemaPointer: string,
    context: ISpecContext,
  ): Pick<IParameterModel, 'defaultValue' | 'isDefaultSent' | 'paginationPurpose'> {
    const { schema } = parameter;
    const isOwnPurpose = schema?.['x-stainless-pagination-property'] !== undefined;
    return {
      defaultValue: schema?.default ?? resolved?.default ?? null,
      isDefaultSent: parameter['x-stainless-useDefault'] === true,
      paginationPurpose: isOwnPurpose
        ? this.readPaginationPurpose(schema, schemaPointer, context)
        : this.readReferencedPurpose(schema, resolved, context),
    };
  }

  /**
   * Reads a parameter's schema with the parameter's own `x-stainless-empty-object` applied to the
   * schema its `$ref` chain ends at: the flag is about that object, not about the reference.
   *
   * @param parameter - the parameter.
   * @param resolved - the schema its schema's `$ref` chain ends at, or `null`.
   * @param context - the schema context, whose declared models a `$ref` may name.
   * @param schemaPointer - where the parameter's own schema is written.
   * @returns the schema to type the parameter from. When it is a `$ref` to a declared model, the
   *   reference is kept and the flag is refused with `Config/NotYetHonoured` (Error), because
   *   inlining the model would lose its name and a model type carries no empty-object mark (F19).
   */
  applyParameterEmptyObject(
    parameter: IOpenApiParameter,
    resolved: IOpenApiSchema | null,
    context: ISchemaContext,
    schemaPointer: string,
  ): IOpenApiSchema | undefined {
    const { schema } = parameter;
    if (parameter['x-stainless-empty-object'] !== true || schema === undefined) {
      return schema;
    }
    const modelName =
      schema.$ref === undefined ? undefined : context.modelNamesByReference.get(schema.$ref);
    if (modelName === undefined) {
      return { ...(resolved ?? schema), 'x-stainless-empty-object': true };
    }
    this.schemaDiagnosticService.report(context, {
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.error,
      message: `x-stainless-empty-object on a parameter whose schema is the declared model ${modelName} is not honoured yet (F19), so the parameter keeps the model.`,
      jsonPointer: `${schemaPointer.replace(/\/schema$/, '')}/x-stainless-empty-object`,
      fix: `Mark the ${modelName} schema with x-stainless-empty-object instead.`,
    });
    return schema;
  }

  /**
   * Reads the pagination purpose of the schema a parameter schema's `$ref` names, located there.
   */
  private readReferencedPurpose(
    schema: IOpenApiSchema | undefined,
    resolved: IOpenApiSchema | null,
    context: ISpecContext,
  ): string | null {
    const reference = schema?.$ref;
    return reference === undefined || resolved === null
      ? null
      : this.readPaginationPurpose(resolved, reference.slice('#'.length), context);
  }

  /**
   * Reports, at each request-body property, the Terraform extensions its body parameter cannot
   * carry: a parameter has no Terraform attribute (ruling M52; F29 is a phase 5 target).
   *
   * @param properties - the body's properties, with what their Terraform extensions say.
   * @param bodyPointer - where the body's schema is written.
   * @param context - the spec and the collector.
   */
  reportUncarriedTerraform(
    properties: readonly IPropertyModel[],
    bodyPointer: string,
    context: ISpecContext,
  ): void {
    for (const { wireName, terraform } of properties) {
      if (terraform !== null) {
        this.schemaDiagnosticService.report(context, {
          code: 'Config/NotYetHonoured',
          severity: DiagnosticSeverity.note,
          message: `The Terraform extensions of the request-body property ${wireName} are not honoured yet (F29); no generated target writes them.`,
          jsonPointer: `${bodyPointer}/properties/${wireName}`,
          fix: null,
        });
      }
    }
  }

  /**
   * Reports each `x-stainless-pagination-property` key other than `purpose`, which pagination
   * (F13) reads and the SDK model does not carry yet. Nothing paginates before F13, so no generated
   * output depends on them: a Note.
   */
  private reportUnreadPaginationKeys(
    value: IJsonObject,
    extensionPointer: string,
    context: ISpecContext,
  ): void {
    for (const key of Object.keys(value).filter((name) => name !== 'purpose')) {
      this.schemaDiagnosticService.report(context, {
        code: 'Config/NotYetHonoured',
        severity: DiagnosticSeverity.note,
        message: `x-stainless-pagination-property.${key} is not honoured yet (F13); nothing paginates until it is.`,
        jsonPointer: `${extensionPointer}/${key}`,
        fix: null,
      });
    }
  }

  /** Reads the three Terraform extensions, or `null` when the schema sets none. */
  private readTerraform(
    node: Exclude<OpenApiSchemaNode, boolean>,
    jsonPointer: string,
    context: ISpecContext,
  ): ITerraformPropertyModel | null {
    const {
      'x-stainless-terraform-configurability': configurability,
      'x-stainless-collection-type': collectionType,
      'x-stainless-terraform-always-send': alwaysSend,
    } = node;
    if (configurability === undefined && collectionType === undefined && alwaysSend === undefined) {
      return null;
    }
    const checkedConfigurability = this.readChoice(
      configurability,
      configurabilityRule,
      `${jsonPointer}/x-stainless-terraform-configurability`,
      context,
    );
    return {
      configurability: checkedConfigurability,
      collectionType: this.readChoice(
        collectionType,
        collectionTypeRule,
        `${jsonPointer}/x-stainless-collection-type`,
        context,
      ),
      isAlwaysSent: this.readAlwaysSend(alwaysSend, checkedConfigurability, jsonPointer, context),
    };
  }

  /**
   * Reads a value that must be one of a list, reporting any other.
   *
   * @returns the value, or `null` when it is absent or not one of the list.
   */
  private readChoice(
    value: JsonValue | undefined,
    rule: IExtensionChoiceRule,
    jsonPointer: string,
    context: ISpecContext,
  ): string | null {
    if (value === undefined) {
      return null;
    }
    if (typeof value === 'string' && rule.choices.includes(value)) {
      return value;
    }
    this.schemaDiagnosticService.report(context, {
      code: rule.code,
      severity: DiagnosticSeverity.warning,
      message: `This value must be one of ${rule.choices.join(', ')}, so it is ignored.`,
      jsonPointer,
      fix: null,
    });
    return null;
  }

  /** Reads `x-stainless-terraform-always-send`, reporting a value or a placement it cannot take. */
  private readAlwaysSend(
    value: JsonValue | undefined,
    configurability: string | null,
    jsonPointer: string,
    context: ISpecContext,
  ): boolean {
    if (value === undefined) {
      return false;
    }
    const isAllowed =
      configurability === null || computedConfigurabilities.includes(configurability);
    if (typeof value === 'boolean' && isAllowed) {
      return value;
    }
    this.schemaDiagnosticService.report(context, {
      code: 'Terraform/XStainlessAlwaysSendInvalid',
      severity: DiagnosticSeverity.warning,
      message:
        'x-stainless-terraform-always-send must be true or false, on a computed or computed_optional attribute, so it is ignored.',
      jsonPointer: `${jsonPointer}/x-stainless-terraform-always-send`,
      fix: null,
    });
    return false;
  }
}
