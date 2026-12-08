import {
  type IOpenApiSchema,
  listForbiddenPropertySets,
  type OpenApiSchemaNode,
  type ReferenceResolverService,
} from '@stainlex/openapi';

import { isNullSchema } from '../constants/null-schema.constant.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IObjectConstraintsModel } from '../interfaces/i-object-constraints-model.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { IRequiredAlternativesModel } from '../interfaces/i-required-alternatives-model.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';

/** The keywords whose entries are a union's variants, `oneOf` first, as `UnionModelService` reads. */
const unionKeys: ReadonlyArray<'oneOf' | 'anyOf'> = ['oneOf', 'anyOf'];

/** An object schema's constraints when it states none of them. */
const noObjectConstraints: IObjectConstraintsModel = {
  minProperties: null,
  maxProperties: null,
  undeclaredRequired: [],
  requiredAlternatives: [],
  forbiddenSets: [],
  composedRequired: [],
};

/** Every keyword whose entries compose a schema, whose properties a `required` may name. */
const compositionKeys: ReadonlyArray<'allOf' | 'oneOf' | 'anyOf'> = ['allOf', 'oneOf', 'anyOf'];

/** The keys an entry that only lists `required` names may hold (T5). */
const requiredOnlyKeys: readonly string[] = ['required', 'type', 'description', 'title'];

/**
 * Reads the keywords of an object schema that constrain its properties beyond their own types
 * (F7, F35): which names are required, how many properties it may have, which required sets it
 * offers as alternatives, and which sets a `not` forbids.
 *
 * @remarks
 * - Reads the schema as written, following each `$ref` without reporting it: the type build that
 *   runs beside it reports a dangling or looping reference once. A reference met again on the way is
 *   not followed twice, so a cycle ends.
 * - The schemas merged into an object are the schema and its `allOf` entries, at any depth, through
 *   a `$ref` that is not a declared model (a declared model is composed, and carries its own).
 * - Every reading is stainlex's own, for generated test values (T2, T4, T5, T6), UNCONFIRMED against
 *   Stainless: no source says how Stainless reads these keywords.
 */
export class ObjectConstraintService {
  /**
   * @param referenceResolverService - looks a `$ref` up without reporting it.
   */
  constructor(private readonly referenceResolverService: ReferenceResolverService) {}

  /**
   * Lists the names an object requires: its own `required` and those of every schema merged into
   * it, so a name one `allOf` entry requires and another declares is required (T2).
   *
   * @param schema - the object schema, already resolved if it was a `$ref`.
   * @param context - the spec and the declared models.
   * @returns the names, each once, in spec order.
   */
  listRequired(schema: IOpenApiSchema, context: ISchemaContext): string[] {
    const names = this.listMergedSchemas(schema, context).flatMap(({ required }) => required ?? []);
    return [...new Set(names)];
  }

  /**
   * Reads what an object schema says of its properties as a whole.
   *
   * @param schema - the object schema, already resolved if it was a `$ref`.
   * @param context - the spec and the declared models.
   * @returns the constraints, or `null` when it states none of them.
   */
  buildConstraints(
    schema: IOpenApiSchema,
    context: ISchemaContext,
  ): IObjectConstraintsModel | null {
    const merged = this.listMergedSchemas(schema, context);
    const declared = this.listDeclaredNames(schema, context, compositionKeys);
    const minimums = merged.flatMap(({ minProperties }) => minProperties ?? []);
    const maximums = merged.flatMap(({ maxProperties }) => maxProperties ?? []);
    return this.toConstraints({
      minProperties: minimums.length === 0 ? null : Math.max(...minimums),
      maxProperties: maximums.length === 0 ? null : Math.min(...maximums),
      undeclaredRequired: this.listRequired(schema, context).filter(
        (name) => !declared.includes(name),
      ),
      requiredAlternatives: merged.flatMap((entry) => this.readAlternatives(entry, context)),
      forbiddenSets: merged.flatMap(({ not }) =>
        not === undefined ? [] : listForbiddenPropertySets(not),
      ),
      composedRequired: [],
    });
  }

  /**
   * Lists the names an object requires that neither its own properties nor its `allOf` chain
   * declare, so they fall to the `oneOf` or `anyOf` beside its fields: each variant must declare
   * them (I3).
   *
   * @param schema - the object schema, already resolved if it was a `$ref`.
   * @param context - the spec and the declared models.
   * @returns the names, in spec order.
   */
  listUnionRequired(schema: IOpenApiSchema, context: ISchemaContext): string[] {
    const declared = this.listDeclaredNames(schema, context, ['allOf']);
    return this.listRequired(schema, context).filter((name) => !declared.includes(name));
  }

  /**
   * Whether a schema's `oneOf` and `anyOf` list only untyped entries that name `required`
   * properties, so the union types nothing beyond the alternative required sets
   * `buildConstraints` reads (D2-e). An entry `{required: [x]}` has no `type`, so typed as a union
   * variant it is `unknown`: an object holding that union is the intersection of its fields and
   * `unknown | unknown`, which no test value can be derived for. Stainlex's own reading, UNCONFIRMED
   * against Stainless.
   *
   * @param schema - the schema holding the `oneOf` or `anyOf`, already resolved if it was a `$ref`.
   * @param context - the spec, to follow an entry's `$ref`.
   * @returns `true` when it has a `oneOf` or an `anyOf` and every entry of each is such an entry;
   *   `false` for an entry with `type: object`, which is typed as an object variant and merged.
   */
  hasOnlyUntypedAlternatives(schema: IOpenApiSchema, context: ISchemaContext): boolean {
    const lists = unionKeys.flatMap((key) => (schema[key] === undefined ? [] : [schema[key]]));
    return (
      lists.length > 0 &&
      lists.every((entries) =>
        entries.every((entry) => {
          const target = this.resolve(entry, context, []);
          return target !== null && target.type === undefined && this.isRequiredOnly(target);
        }),
      )
    );
  }

  /**
   * Applies a `required` written beside a lone `allOf` entry or a `oneOf` / `anyOf` to the type the
   * schema is typed as: the entry's object, or every object variant of the union (T2).
   *
   * @param type - the schema's type: its one entry's, or its union.
   * @param schema - the schema, whose `required` is applied.
   * @param context - the spec, to find the names its entries declare.
   * @returns the type with those properties required. A name the entry, or a variant's own entry
   *   (its properties and `allOf` chain), does not declare is added to that object's
   *   `undeclaredRequired`, so a union takes another variant (I3). A declared model or shared type
   *   becomes an object that composes it and requires the names of it (I4); any other type is
   *   returned as it is.
   */
  requireProperties(
    type: TypeReference,
    schema: IOpenApiSchema,
    context: ISchemaContext,
  ): TypeReference {
    const names = schema.required ?? [];
    if (names.length === 0) {
      return type;
    }
    const declared = this.listDeclaredNames(schema, context, compositionKeys);
    if (type.kind !== TypeReferenceKind.union) {
      return this.requireTypeProperties(type, names, declared);
    }
    const entries = this.listVariantEntries(schema, context);
    const isMatched = entries.length === type.variants.length;
    const variants = type.variants.map((variant, index) => {
      const entry = isMatched ? entries[index] : undefined;
      const variantDeclared =
        entry === undefined ? declared : this.listDeclaredNames(entry, context, ['allOf']);
      return { ...variant, type: this.requireTypeProperties(variant.type, names, variantDeclared) };
    });
    return { ...type, variants };
  }

  /**
   * Requires the given names of one type: an object's properties, or, for a declared model or a
   * shared type, of that model's fields through an object that composes it (`composedRequired`),
   * since the model's one definition cannot change for this use. Any other type is returned as it
   * is.
   */
  private requireTypeProperties(
    type: TypeReference,
    names: readonly string[],
    declared: readonly string[],
  ): TypeReference {
    if (type.kind === TypeReferenceKind.object) {
      return this.requireObjectProperties(type, names, declared);
    }
    if (type.kind !== TypeReferenceKind.model) {
      return type;
    }
    const composing: IObjectTypeReference = {
      kind: TypeReferenceKind.object,
      properties: [],
      additionalProperties: null,
      isClosed: false,
      composedModels: [{ ...type, isNullable: false }],
      unmergedTypes: [],
      objectConstraints: { ...noObjectConstraints, composedRequired: names },
      isNullable: type.isNullable,
      description: null,
      isEmptyObject: false,
      nestedName: null,
      namingOverrides: [],
      hasArraySuffix: false,
    };
    return this.requireObjectProperties(composing, names, declared);
  }

  /**
   * Lists a union schema's non-null `oneOf`, or else `anyOf`, entries, each resolved, in the order
   * `UnionModelService` types them as variants (`isNullSchema`). A
   * boolean entry is left out, so the count no longer matches and the caller falls back.
   */
  private listVariantEntries(schema: IOpenApiSchema, context: ISchemaContext): IOpenApiSchema[] {
    return (schema.oneOf ?? schema.anyOf ?? []).flatMap((entry) => {
      const resolved = isNullSchema(entry) ? null : this.resolve(entry, context, []);
      return resolved === null ? [] : [resolved];
    });
  }

  /**
   * Marks an object's properties of the given names required, and records those `declared` lacks as
   * undeclared.
   */
  private requireObjectProperties(
    type: IObjectTypeReference,
    names: readonly string[],
    declared: readonly string[],
  ): IObjectTypeReference {
    const undeclared = names.filter((name) => !declared.includes(name));
    const properties = type.properties.map((property) =>
      names.includes(property.wireName) ? { ...property, isRequired: true } : property,
    );
    const current = type.objectConstraints ?? noObjectConstraints;
    const objectConstraints = this.toConstraints({
      ...current,
      undeclaredRequired: [...new Set([...current.undeclaredRequired, ...undeclared])],
    });
    return { ...type, properties, objectConstraints };
  }

  /** Returns the constraints, or `null` when none of them is stated. */
  private toConstraints(constraints: IObjectConstraintsModel): IObjectConstraintsModel | null {
    const isEmpty =
      constraints.minProperties === null &&
      constraints.maxProperties === null &&
      constraints.undeclaredRequired.length === 0 &&
      constraints.requiredAlternatives.length === 0 &&
      constraints.forbiddenSets.length === 0 &&
      constraints.composedRequired.length === 0;
    return isEmpty ? null : constraints;
  }

  /**
   * Reads a schema's `oneOf` and `anyOf` whose every entry only lists `required` names (T5): each is
   * one set of alternatives.
   */
  private readAlternatives(
    schema: IOpenApiSchema,
    context: ISchemaContext,
  ): IRequiredAlternativesModel[] {
    return unionKeys.flatMap((key) => {
      const entries = (schema[key] ?? []).map((entry) => this.resolve(entry, context, []));
      const alternatives = entries.flatMap((entry) =>
        entry !== null && this.isRequiredOnly(entry) ? [entry.required ?? []] : [],
      );
      const isAlternatives = entries.length > 0 && alternatives.length === entries.length;
      return isAlternatives ? [{ alternatives, isExclusive: key === 'oneOf' }] : [];
    });
  }

  /** Whether a union entry only lists `required` names, beside at most `type: object` and prose. */
  private isRequiredOnly(entry: IOpenApiSchema): boolean {
    const hasNames = (entry.required?.length ?? 0) > 0;
    const isObjectOrUntyped = entry.type === undefined || entry.type === 'object';
    return (
      hasNames &&
      isObjectOrUntyped &&
      Object.keys(entry).every((key) => requiredOnlyKeys.includes(key))
    );
  }

  /** Lists the schema and the schemas merged into it, through `$ref`s that are not declared models. */
  private listMergedSchemas(schema: IOpenApiSchema, context: ISchemaContext): IOpenApiSchema[] {
    return this.listLinkedSchemas(schema, context, ['allOf'], false);
  }

  /**
   * Lists every property name a schema, its compositions and the schemas they reference declare, so
   * a `required` name none of them declares is known to be undeclared.
   */
  private listDeclaredNames(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    keys: ReadonlyArray<'allOf' | 'oneOf' | 'anyOf'>,
  ): string[] {
    return this.listLinkedSchemas(schema, context, keys, true).flatMap(({ properties }) =>
      Object.keys(properties ?? {}),
    );
  }

  /**
   * Lists a schema and the entries of its composition keywords, depth first, each `$ref` followed
   * to the schema at its end: a declared model's only when `followsModels`.
   */
  private listLinkedSchemas(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    keys: ReadonlyArray<'allOf' | 'oneOf' | 'anyOf'>,
    followsModels: boolean,
  ): IOpenApiSchema[] {
    const linked: IOpenApiSchema[] = [];
    const seenReferences: string[] = [];
    const visit = (node: OpenApiSchemaNode): void => {
      const reference = typeof node === 'boolean' ? undefined : node.$ref;
      const isSkipped =
        !followsModels && reference !== undefined && context.modelNamesByReference.has(reference);
      const target = isSkipped ? null : this.resolve(node, context, seenReferences);
      if (target !== null) {
        linked.push(target);
        keys.forEach((key) => (target[key] ?? []).forEach(visit));
      }
    };
    visit(schema);
    return linked;
  }

  /**
   * Follows a node's `$ref` chain to the schema at its end, recording each reference in `seen`.
   *
   * @returns the schema; `null` for a boolean schema, a dangling reference or one already seen.
   */
  private resolve(
    node: OpenApiSchemaNode,
    context: ISpecContext,
    seen: string[],
  ): IOpenApiSchema | null {
    let current: IOpenApiSchema | null = typeof node === 'boolean' ? null : node;
    while (current?.$ref !== undefined) {
      const reference: string = current.$ref;
      if (seen.includes(reference)) {
        return null;
      }
      seen.push(reference);
      current = this.referenceResolverService.lookUp(context.spec, reference);
    }
    return current;
  }
}
