import {
  type IOpenApiSchema,
  isForbiddenPropertySet,
  type OpenApiSchemaNode,
  type ReferenceResolverService,
} from '@stainlex/openapi';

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
};

/** The keys an entry that only lists `required` names may hold (T5). */
const requiredOnlyKeys: readonly string[] = ['required', 'type', 'description', 'title'];

/**
 * Reads the keywords of an object schema that constrain its properties beyond their own types
 * (F7, F19, F35): which property the server sets (`readOnly`), which names are required, how many
 * properties it may have, which required sets it offers as alternatives, and which sets a `not`
 * forbids.
 *
 * @remarks
 * - Reads the schema as written, following each `$ref` without reporting it: the type build that
 *   runs beside it reports a dangling or looping reference once. A reference met again on the way is
 *   not followed twice, so a cycle ends.
 * - The schemas merged into an object are the schema and its `allOf` entries, at any depth, through
 *   a `$ref` that is not a declared model (a declared model is composed, and carries its own).
 * - Every reading below the `readOnly` one is stainlex's own, for generated test values (T2, T4, T5,
 *   T6), UNCONFIRMED against Stainless: no source says how Stainless reads these keywords.
 */
export class ObjectConstraintService {
  /**
   * @param referenceResolverService - looks a `$ref` up without reporting it.
   */
  constructor(private readonly referenceResolverService: ReferenceResolverService) {}

  /**
   * Tells whether a property's schema marks it `readOnly`: on the schema itself, on the schema its
   * `$ref` names (hop by hop), or on any of its `allOf` entries, at any depth.
   *
   * @param node - the property's schema as written.
   * @param context - the spec the references resolve in.
   * @returns `true` when any of them says `readOnly: true`; a declared model's schema is read too.
   * @remarks
   * OpenAPI puts the marker on the property's own schema. A spec that writes
   * `allOf: [{$ref}, {readOnly: true}]` or a `$ref` to a `readOnly` component means the same, so
   * all three are read alike; how Stainless reads the last two is UNCONFIRMED.
   */
  isReadOnly(node: OpenApiSchemaNode, context: ISchemaContext): boolean {
    if (typeof node === 'boolean') {
      return false;
    }
    return this.listLinkedSchemas(node, context, ['allOf'], true).some(
      ({ readOnly }) => readOnly === true,
    );
  }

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
    const declared = this.listDeclaredNames(schema, context);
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
        not !== undefined && isForbiddenPropertySet(not) ? [not.required ?? []] : [],
      ),
    });
  }

  /**
   * Applies a `required` written beside a lone `allOf` entry or a `oneOf` / `anyOf` to the type the
   * schema is typed as: the entry's object, or every object variant of the union (T2).
   *
   * @param type - the schema's type: its one entry's, or its union.
   * @param schema - the schema, whose `required` is applied.
   * @param context - the spec, to find the names its entries declare.
   * @returns the type with those properties required; a name no entry declares is added to each
   *   object's `undeclaredRequired`. A declared model, and any type that is not an object or a union,
   *   is returned as it is.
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
    const declared = this.listDeclaredNames(schema, context);
    const undeclared = names.filter((name) => !declared.includes(name));
    if (type.kind === TypeReferenceKind.object) {
      return this.requireObjectProperties(type, names, undeclared);
    }
    if (type.kind !== TypeReferenceKind.union) {
      return type;
    }
    const variants = type.variants.map((variant) =>
      variant.type.kind === TypeReferenceKind.object
        ? { ...variant, type: this.requireObjectProperties(variant.type, names, undeclared) }
        : variant,
    );
    return { ...type, variants };
  }

  /** Marks an object's properties of the given names required and records the undeclared ones. */
  private requireObjectProperties(
    type: IObjectTypeReference,
    names: readonly string[],
    undeclared: readonly string[],
  ): IObjectTypeReference {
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
      constraints.forbiddenSets.length === 0;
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
  private listDeclaredNames(schema: IOpenApiSchema, context: ISchemaContext): string[] {
    return this.listLinkedSchemas(schema, context, ['allOf', 'oneOf', 'anyOf'], true).flatMap(
      ({ properties }) => Object.keys(properties ?? {}),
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
