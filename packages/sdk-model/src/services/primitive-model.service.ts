import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiSchema } from '@stainlex/openapi';

import { primitiveKindBySchemaType } from '../constants/primitive-kind-by-schema-type.constant.js';
import { fieldKeywords } from '../constants/schema-shape.constant.js';
import { schemaTypingKeys } from '../constants/schema-typing-keys.constant.js';
import { readValueConstraints } from '../constants/value-constraint-read.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IPrimitiveTypeReference } from '../interfaces/i-primitive-type-reference.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISchemaWalk } from '../interfaces/i-schema-walk.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/**
 * Types a scalar schema (F7): its primitive kind, its `format` and its value constraints, or
 * `unknown`.
 *
 * @remarks
 * - A multi-type schema (`[integer, number]`) stays `unknown`.
 * - A schema with no type information at all is `unknown` with `Schema/ObjectHasNoProperties`.
 * - Fields beside `type: string` (`properties`, `additionalProperties`) are ignored, each with
 *   `Schema/KeywordIgnoredForType` (T18).
 * - A 3.1 numeric `exclusiveMinimum` is the bound itself and wins over `minimum`; a 3.0 boolean
 *   only marks `minimum` exclusive.
 */
export class PrimitiveModelService {
  /**
   * @param schemaDiagnosticService - reports a schema with no type information, once per pointer.
   */
  constructor(private readonly schemaDiagnosticService: SchemaDiagnosticService) {}

  /**
   * Types a schema that is neither a value list, a union, an object nor an array.
   *
   * @param schema - the schema.
   * @param context - the build's schema context.
   * @param walk - where the schema sits, which locates its finding.
   * @returns its primitive with `format` and constraints, or `unknown` when its type is not one
   *   scalar type.
   */
  buildPrimitive(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): IPrimitiveTypeReference {
    const isNullable = schema.nullable === true;
    const primitive =
      typeof schema.type === 'string' ? primitiveKindBySchemaType.get(schema.type) : undefined;
    if (primitive === undefined) {
      if (!schemaTypingKeys.some((key) => schema[key] !== undefined)) {
        this.schemaDiagnosticService.reportNoProperties(
          context,
          walk.jsonPointer,
          'The schema has no type information',
        );
      }
      return this.toUnknown(isNullable);
    }
    this.reportIgnoredFields(schema, context, walk.jsonPointer);
    return {
      kind: TypeReferenceKind.primitive,
      primitive,
      format: schema.format ?? null,
      constraints: readValueConstraints(schema),
      isNullable,
      isRecursionCut: false,
    };
  }

  /**
   * Reports each field keyword of a schema typed as a scalar as ignored: the schema follows its
   * `type` (T18, ruling 2026-11-06). Only `type: string` reaches here with fields, because
   * `isObjectSchema` types any other schema with fields as an object.
   *
   * @param schema - the schema, typed as a scalar.
   * @param context - the spec, the collector and the findings already raised.
   * @param jsonPointer - the schema's pointer; each finding sits at its keyword below it, so one
   *   schema raises one finding per ignored keyword (D5 review I1).
   * @remarks
   * Stainless's handling of such a schema is UNCONFIRMED.
   */
  private reportIgnoredFields(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    jsonPointer: string,
  ): void {
    for (const keyword of fieldKeywords.filter((key) => schema[key] !== undefined)) {
      this.schemaDiagnosticService.report(context, {
        code: 'Schema/KeywordIgnoredForType',
        severity: DiagnosticSeverity.warning,
        message: `\`${keyword}\` is ignored because the schema's type is \`${String(schema.type)}\`.`,
        jsonPointer: `${jsonPointer}/${keyword}`,
        fix: `Remove ${keyword}, or set type: object if the value is an object.`,
      });
    }
  }

  /**
   * Builds the `unknown` type.
   *
   * @param isNullable - whether `null` is also a valid value.
   * @returns `unknown`, with no format and no constraints.
   */
  toUnknown(isNullable: boolean): IPrimitiveTypeReference {
    return {
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.unknown,
      format: null,
      constraints: null,
      isNullable,
      isRecursionCut: false,
    };
  }

  /**
   * Builds the `unknown` a recursive schema that is not a model is cut to, where it recurs
   * (ruling D1-a).
   *
   * @param isNullable - whether `null` is also a valid value.
   * @returns `unknown`, with no format and no constraints, marked `isRecursionCut`.
   */
  toRecursionCut(isNullable: boolean): IPrimitiveTypeReference {
    return { ...this.toUnknown(isNullable), isRecursionCut: true };
  }
}
