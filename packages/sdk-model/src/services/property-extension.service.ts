import type { IJsonObject, JsonValue } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { OpenApiSchemaNode } from '@stainlex/openapi';

import type { IExtensionChoiceRule } from '../interfaces/i-extension-choice-rule.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { ITerraformPropertyModel } from '../interfaces/i-terraform-property-model.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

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
 * feature to act on (F8, D31): its pagination purpose (F13) and its Terraform attribute (F29).
 *
 * @remarks
 * - `x-stainless-pagination-property` is read for its `purpose`; one without a string `purpose` is
 *   `OAS/ExtensionShapeInvalid` (Warning). Its other keys belong to F13 and are not read yet.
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
   */
  constructor(private readonly schemaDiagnosticService: SchemaDiagnosticService) {}

  /**
   * Reads a property schema's carried extensions.
   *
   * @param node - the property's schema.
   * @param jsonPointer - the schema's pointer, where its findings are located.
   * @param context - the spec and the collector.
   * @returns its pagination purpose and Terraform attribute.
   */
  readPropertyExtensions(
    node: OpenApiSchemaNode,
    jsonPointer: string,
    context: ISpecContext,
  ): Pick<IPropertyModel, 'paginationPurpose' | 'terraform'> {
    return {
      paginationPurpose: this.readPaginationPurpose(node, jsonPointer, context),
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
    if (value === undefined) {
      return null;
    }
    const purpose = this.isJsonObject(value) ? value.purpose : undefined;
    if (typeof purpose !== 'string') {
      this.schemaDiagnosticService.report(context, {
        code: 'OAS/ExtensionShapeInvalid',
        severity: DiagnosticSeverity.warning,
        message: 'x-stainless-pagination-property must name its purpose, so it is ignored.',
        jsonPointer: `${jsonPointer}/x-stainless-pagination-property`,
        fix: 'Add purpose, for example next_cursor_field.',
      });
      return null;
    }
    return purpose;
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

  private isJsonObject(value: JsonValue): value is IJsonObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
