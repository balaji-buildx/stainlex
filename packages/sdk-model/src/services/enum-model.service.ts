import { isJsonArray, isJsonObject } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiSchema, OpenApiEnumMember } from '@stainlex/openapi';

import { primitiveKindBySchemaType } from '../constants/primitive-kind-by-schema-type.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { ISchemaFinding } from '../interfaces/i-schema-finding.js';
import type { IEnumMemberModel } from '../interfaces/i-enum-member-model.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/**
 * Models the schemas that list their values: a 3.1 `const`, and an `enum` with its `x-stainless-*`
 * member extensions (F7).
 *
 * @remarks
 * - A `null` member is not a member: it makes the enum nullable (Review Focus 2). Only an all-`null`
 *   enum is `Schema/EnumIsAmbiguous`, and its `enum` is ignored.
 * - `x-enum-descriptions` and `x-stainless-enum-deprecations` run parallel to the whole `enum`,
 *   `null` included, so each member reads them at its original index.
 * - A member that is an object or an array is not a primitive: `Schema/EnumMemberTypeNotValid`
 *   (Note, S9) at that member, which is left out. An enum with no scalar member left is ignored and
 *   the schema read without it. A non-scalar `const`, a one-value enum, is treated the same way.
 * - Scalar members of different JSON types are `Schema/InconsistentEnumMembers`, and the schema is
 *   `unknown`.
 * - A `const` beside an `enum` that does not list exactly that value is `Schema/ConstAndEnumMismatch`;
 *   the `const` wins (UNCONFIRMED, D38: the catalogue says only that the outcome is stated).
 * - `x-stainless-const` on a one-member enum makes a constant; on several members it is
 *   `Schema/ConstEnumHasMultipleMembers` and ignored. A one-member enum without it is
 *   `Schema/EnumHasOneMember`, asking the author to confirm it.
 */
export class EnumModelService {
  /**
   * @param schemaDiagnosticService - raises the enum findings once per schema.
   */
  constructor(private readonly schemaDiagnosticService: SchemaDiagnosticService) {}

  /**
   * Builds the type of a schema that lists its values.
   *
   * @param schema - the schema, already resolved if it was a `$ref`.
   * @param jsonPointer - where the schema sits, for its findings.
   * @param context - the spec and the collector.
   * @returns a constant, an enum or `unknown`; `null` when the schema lists no values, or when its
   *   `const` or `enum` is ignored, so the caller reads the schema as if it were absent.
   */
  buildValueListType(
    schema: IOpenApiSchema,
    jsonPointer: string,
    context: ISpecContext,
  ): TypeReference | null {
    if (schema.const !== undefined) {
      return this.buildConstantType(schema, schema.const, jsonPointer, context);
    }
    if (schema.enum === undefined) {
      return null;
    }
    return this.buildEnumType(schema, schema.enum, jsonPointer, context);
  }

  /**
   * Types a 3.1 `const`, checking it against an `enum` beside it.
   */
  private buildConstantType(
    schema: IOpenApiSchema,
    value: OpenApiEnumMember,
    jsonPointer: string,
    context: ISpecContext,
  ): TypeReference | null {
    const listedValues = schema.enum?.filter((member) => member !== null);
    const isEnumOfConst = listedValues?.length === 1 && listedValues[0] === value;
    if (listedValues !== undefined && !isEnumOfConst) {
      this.report(context, jsonPointer, {
        code: 'Schema/ConstAndEnumMismatch',
        severity: DiagnosticSeverity.warning,
        message: 'The const and the enum beside it allow different values; the const is used.',
      });
    }
    if (this.isScalar(value)) {
      return {
        kind: TypeReferenceKind.constant,
        value,
        isNullable: schema.nullable === true,
        isNominal: schema['x-stainless-nominal'] === true,
        isAutoFilled: false,
      };
    }
    this.reportNonScalarMember(context, `${jsonPointer}/const`);
    return null;
  }

  private buildEnumType(
    schema: IOpenApiSchema,
    values: readonly OpenApiEnumMember[],
    jsonPointer: string,
    context: ISpecContext,
  ): TypeReference | null {
    const nonNullValues = values.filter((value) => value !== null);
    if (nonNullValues.length === 0) {
      this.report(context, jsonPointer, {
        code: 'Schema/EnumIsAmbiguous',
        severity: DiagnosticSeverity.warning,
        message: 'The enum lists only null, so it is ignored and the schema read without it.',
      });
      return null;
    }
    const isNullable = schema.nullable === true || nonNullValues.length < values.length;
    const scalarValues = this.keepScalarValues(values, jsonPointer, context);
    if (scalarValues.length === 0) {
      return null;
    }
    if (this.reportMixedTypes(scalarValues, jsonPointer, context)) {
      return {
        kind: TypeReferenceKind.primitive,
        primitive: PrimitiveKind.unknown,
        format: null,
        constraints: null,
        isNullable,
        isRecursionCut: false,
      };
    }
    const [onlyValue] = scalarValues;
    if (
      schema['x-stainless-const'] === true &&
      onlyValue !== undefined &&
      scalarValues.length === 1
    ) {
      return {
        kind: TypeReferenceKind.constant,
        value: onlyValue,
        isNullable,
        isNominal: schema['x-stainless-nominal'] === true,
        isAutoFilled: true,
      };
    }
    this.reportMemberCount(schema, scalarValues.length, jsonPointer, context);
    return {
      kind: TypeReferenceKind.enum,
      primitive: this.resolvePrimitive(schema, scalarValues),
      members: this.buildMembers(schema, values),
      isNullable,
      isNominal: schema['x-stainless-nominal'] === true,
      namingOverrides: [],
    };
  }

  /**
   * Keeps the scalar members, raising `Schema/EnumMemberTypeNotValid` at each object or array one.
   */
  private keepScalarValues(
    values: readonly OpenApiEnumMember[],
    jsonPointer: string,
    context: ISpecContext,
  ): Array<IEnumMemberModel['value']> {
    return values.flatMap((value, index) => {
      if (value !== null && !this.isScalar(value)) {
        this.reportNonScalarMember(context, `${jsonPointer}/enum/${String(index)}`);
      }
      return value !== null && this.isScalar(value) ? [value] : [];
    });
  }

  private reportNonScalarMember(context: ISpecContext, jsonPointer: string): void {
    this.report(context, jsonPointer, {
      code: 'Schema/EnumMemberTypeNotValid',
      severity: DiagnosticSeverity.note,
      message:
        'The value is an object or an array, not a primitive, so it is left out of the type.',
    });
  }

  /**
   * Raises `Schema/InconsistentEnumMembers` when the members are of more than one JSON type.
   *
   * @returns whether they are.
   */
  private reportMixedTypes(
    values: readonly OpenApiEnumMember[],
    jsonPointer: string,
    context: ISpecContext,
  ): boolean {
    const valueTypes = new Set(values.map((value) => this.describeJsonType(value)));
    if (valueTypes.size > 1) {
      this.report(context, jsonPointer, {
        code: 'Schema/InconsistentEnumMembers',
        severity: DiagnosticSeverity.error,
        message: `The enum mixes members of types ${[...valueTypes].join(', ')}, so its type is unknown.`,
      });
    }
    return valueTypes.size > 1;
  }

  /**
   * Raises the findings that depend on how many members an enum has.
   */
  private reportMemberCount(
    schema: IOpenApiSchema,
    memberCount: number,
    jsonPointer: string,
    context: ISpecContext,
  ): void {
    if (schema['x-stainless-const'] === true) {
      this.report(context, jsonPointer, {
        code: 'Schema/ConstEnumHasMultipleMembers',
        severity: DiagnosticSeverity.warning,
        message: `x-stainless-const is set on an enum of ${String(memberCount)} members, so it is ignored.`,
      });
    } else if (memberCount === 1) {
      this.report(context, jsonPointer, {
        code: 'Schema/EnumHasOneMember',
        severity: DiagnosticSeverity.note,
        message: 'The enum has one member. Confirm that it is meant to be an enum.',
      });
    }
  }

  /**
   * Builds the members in `enum` order, reading the parallel extensions at each original index.
   */
  private buildMembers(
    schema: IOpenApiSchema,
    values: readonly OpenApiEnumMember[],
  ): IEnumMemberModel[] {
    return values.flatMap((value, index) =>
      value === null || !this.isScalar(value)
        ? []
        : [
            {
              value,
              name: this.resolveMemberName(schema, value),
              description: this.readDescription(schema, index),
              deprecation: this.readDeprecation(schema, index),
            },
          ],
    );
  }

  /**
   * Finds the name `x-stainless-renameMap` gives a value: the map is keyed by name, so this looks
   * the value up among its entries. The first name, in source order, wins. A map that is not an
   * object is ignored; the extension scan reports it.
   */
  private resolveMemberName(
    schema: IOpenApiSchema,
    value: IEnumMemberModel['value'],
  ): string | null {
    const renameMap = schema['x-stainless-renameMap'];
    if (!isJsonObject(renameMap)) {
      return null;
    }
    return Object.entries(renameMap).find(([, original]) => original === value)?.[0] ?? null;
  }

  private readDescription(schema: IOpenApiSchema, index: number): string | null {
    const descriptions = schema['x-enum-descriptions'];
    const description = isJsonArray(descriptions) ? descriptions[index] : undefined;
    return typeof description === 'string' ? description : null;
  }

  private readDeprecation(schema: IOpenApiSchema, index: number): string | null {
    const deprecations = schema['x-stainless-enum-deprecations'];
    const deprecation = isJsonArray(deprecations) ? deprecations[index] : undefined;
    if (typeof deprecation === 'string') {
      return deprecation;
    }
    return deprecation === true ? '' : null;
  }

  /**
   * Picks the members' scalar: the schema's `type` when it names one, else the members' own type.
   */
  private resolvePrimitive(
    schema: IOpenApiSchema,
    values: ReadonlyArray<IEnumMemberModel['value']>,
  ): PrimitiveKind {
    const declared =
      typeof schema.type === 'string' ? primitiveKindBySchemaType.get(schema.type) : undefined;
    if (declared !== undefined) {
      return declared;
    }
    const [firstValue] = values;
    if (typeof firstValue === 'string') {
      return PrimitiveKind.string;
    }
    if (typeof firstValue === 'boolean') {
      return PrimitiveKind.boolean;
    }
    return values.every((value) => Number.isInteger(value))
      ? PrimitiveKind.integer
      : PrimitiveKind.number;
  }

  /** Names a value's JSON type; integers and other numbers are one type. */
  private describeJsonType(value: OpenApiEnumMember): string {
    if (Array.isArray(value)) {
      return 'array';
    }
    return typeof value;
  }

  private isScalar(value: OpenApiEnumMember): value is IEnumMemberModel['value'] {
    return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
  }

  private report(
    context: ISpecContext,
    jsonPointer: string,
    finding: Pick<ISchemaFinding, 'code' | 'severity' | 'message'>,
  ): void {
    this.schemaDiagnosticService.report(context, { ...finding, jsonPointer, fix: null });
  }
}
