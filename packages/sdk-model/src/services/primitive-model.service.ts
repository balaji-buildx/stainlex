import type { IOpenApiSchema } from '@stainlex/openapi';

import { primitiveKindBySchemaType } from '../constants/primitive-kind-by-schema-type.constant.js';
import { schemaTypingKeys } from '../constants/schema-typing-keys.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IPrimitiveTypeReference } from '../interfaces/i-primitive-type-reference.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISchemaWalk } from '../interfaces/i-schema-walk.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IValueConstraintsModel } from '../interfaces/i-value-constraints-model.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/**
 * Types a scalar schema (F7): its primitive kind, its `format` and its value constraints, or
 * `unknown`.
 *
 * @remarks
 * - A multi-type schema (`[integer, number]`) stays `unknown`.
 * - A schema with no type information at all is `unknown` with `Schema/ObjectHasNoProperties`.
 * - A 3.1 numeric `exclusiveMinimum` is the bound itself and wins over `minimum`; a 3.0 boolean
 *   only marks `minimum` exclusive.
 * - A lone `allOf` entry keeps the scalar keywords written beside it, the strictest of each bound
 *   winning (`applySiblingConstraints`, T2).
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
    return {
      kind: TypeReferenceKind.primitive,
      primitive,
      format: schema.format ?? null,
      constraints: this.buildConstraints(schema),
      isNullable,
    };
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
    };
  }

  /**
   * Reads a scalar's bounds, lengths and pattern into one form.
   *
   * @returns the constraints, or `null` when the schema states none.
   */
  /**
   * Applies the keywords written beside a lone `allOf` entry to the entry's type: `nullable`, and,
   * for a scalar, the `format` it lacks and the bounds, lengths and pattern beside it, the strictest
   * of each winning (T2), so `{allOf: [{maxLength: 32}], minLength: 32}` is a string of exactly 32.
   *
   * @param type - the entry's type.
   * @param schema - the schema holding the lone `allOf`.
   * @returns the type with those keywords applied; any type but a scalar only takes `nullable`.
   * @remarks
   * The entry's own `pattern` wins over one beside it, because one pattern cannot hold both; this
   * is stainlex's own reading, UNCONFIRMED against Stainless. The same strictest-wins rule is
   * `ScalarCompositionService.mergeConstraints` in the TypeScript target, for an `allOf` of scalars.
   */
  applySiblingConstraints(type: TypeReference, schema: IOpenApiSchema): TypeReference {
    const nullableType = schema.nullable === true ? { ...type, isNullable: true } : type;
    const sibling = this.buildConstraints(schema);
    const hasSiblingKeywords = sibling !== null || schema.format !== undefined;
    if (nullableType.kind !== TypeReferenceKind.primitive || !hasSiblingKeywords) {
      return nullableType;
    }
    return {
      ...nullableType,
      format: nullableType.format ?? schema.format ?? null,
      constraints: this.mergeStrictest(nullableType.constraints, sibling),
    };
  }

  /**
   * Takes the strictest of each bound and length of two constraints, and the first's pattern; the
   * one stated when only one is.
   */
  private mergeStrictest(
    own: IValueConstraintsModel | null,
    sibling: IValueConstraintsModel | null,
  ): IValueConstraintsModel | null {
    return own === null || sibling === null ? (own ?? sibling) : this.mergeBoth(own, sibling);
  }

  /** Takes the strictest of each bound and length of two constraints, and the first's pattern. */
  private mergeBoth(
    first: IValueConstraintsModel,
    second: IValueConstraintsModel,
  ): IValueConstraintsModel {
    const lower = this.isStricterMinimum(second, first) ? second : first;
    const upper = this.isStricterMaximum(second, first) ? second : first;
    return {
      minimum: lower.minimum,
      isMinimumExclusive: lower.isMinimumExclusive,
      maximum: upper.maximum,
      isMaximumExclusive: upper.isMaximumExclusive,
      minLength: this.pickLength(first.minLength, second.minLength, Math.max),
      maxLength: this.pickLength(first.maxLength, second.maxLength, Math.min),
      pattern: first.pattern ?? second.pattern,
    };
  }

  /** Whether one lower bound is stricter than another: larger, or as large and exclusive. */
  private isStricterMinimum(
    candidate: IValueConstraintsModel,
    current: IValueConstraintsModel,
  ): boolean {
    if (candidate.minimum === null || current.minimum === null) {
      return current.minimum === null && candidate.minimum !== null;
    }
    return (
      candidate.minimum > current.minimum ||
      (candidate.minimum === current.minimum && candidate.isMinimumExclusive)
    );
  }

  /** Whether one upper bound is stricter than another: smaller, or as small and exclusive. */
  private isStricterMaximum(
    candidate: IValueConstraintsModel,
    current: IValueConstraintsModel,
  ): boolean {
    if (candidate.maximum === null || current.maximum === null) {
      return current.maximum === null && candidate.maximum !== null;
    }
    return (
      candidate.maximum < current.maximum ||
      (candidate.maximum === current.maximum && candidate.isMaximumExclusive)
    );
  }

  /** Picks one of two lengths with `pick`, or the one stated when only one is. */
  private pickLength(
    first: number | null,
    second: number | null,
    pick: (left: number, right: number) => number,
  ): number | null {
    return first === null || second === null ? (first ?? second) : pick(first, second);
  }

  private buildConstraints(schema: IOpenApiSchema): IValueConstraintsModel | null {
    const { minimum, maximum, exclusiveMinimum, exclusiveMaximum, minLength, maxLength } = schema;
    const stated = [minimum, maximum, exclusiveMinimum, exclusiveMaximum, minLength, maxLength];
    if (stated.every((value) => value === undefined) && schema.pattern === undefined) {
      return null;
    }
    return {
      minimum: this.readBound(minimum, exclusiveMinimum),
      maximum: this.readBound(maximum, exclusiveMaximum),
      isMinimumExclusive: this.isExclusive(exclusiveMinimum),
      isMaximumExclusive: this.isExclusive(exclusiveMaximum),
      minLength: minLength ?? null,
      maxLength: maxLength ?? null,
      pattern: schema.pattern ?? null,
    };
  }

  /**
   * Reads a numeric bound: a 3.1 numeric `exclusiveMinimum` is the bound itself and wins over
   * `minimum`; a 3.0 boolean only marks `minimum` exclusive.
   */
  private readBound(
    inclusive: number | undefined,
    exclusive: boolean | number | undefined,
  ): number | null {
    return typeof exclusive === 'number' ? exclusive : (inclusive ?? null);
  }

  /** Whether a bound is exclusive: a 3.1 number, or a 3.0 `true`. */
  private isExclusive(exclusive: boolean | number | undefined): boolean {
    return exclusive !== undefined && exclusive !== false;
  }
}
