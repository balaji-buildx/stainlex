import {
  type IModelDefinition,
  type IUnionTypeReference,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { pythonTarget } from './python-target.constant.js';

/** The container a list param is written in, by its item. */
export type ListParamHead = 'Iterable' | 'List';

/**
 * Picks a list param's container by its item (`PythonAnnotationService`, class remarks):
 * - `Iterable` for an object, a map, an object model or a model aliasing a union of object models
 *   (`A types/message_create_params.py:45,200@40155da`, `A types/memory_tool_20250818_param.py:33@40155da`);
 * - `List` for a literal, or a model aliasing scalars or literals
 *   (`A types/code_execution_tool_20250522_param.py:22@40155da`; `A types/completion_create_params.py:100@40155da`
 *   with `A types/anthropic_beta_param.py:10@40155da`);
 * - for an inline union, the container its variants agree on, read by the same rule as a model's
 *   aliased union (task 480): every variant an object or an object model is `Iterable`
 *   (`A types/content_block_source_param.py:14@40155da` with
 *   `A types/content_block_source_content_param.py`, whose union A declares as a model), every one a
 *   scalar or a literal is `List` (`A types/model_list_params.py:33@40155da` with
 *   `A types/anthropic_beta_param.py:10@40155da`). The parity config leaves both unions inline, so
 *   the inline form is the declared one written in place (UNCONFIRMED: no pinned SDK inlines one).
 *
 * @param items - the list's item type, not nullable.
 * @param modelsByName - the written models, by name.
 * @returns the container, or `null` for an item no SDK shows in a list param (a plain scalar other
 *   than a string, or a union mixing objects with scalars or holding a list).
 */
export function findListParamHead(
  items: TypeReference,
  modelsByName: ReadonlyMap<string, IModelDefinition>,
): ListParamHead | null {
  if (items.kind === TypeReferenceKind.union) {
    return findUnionListParamHead(listPythonVariants(items), modelsByName);
  }
  if (items.kind === TypeReferenceKind.model) {
    return findModelListParamHead(items.name, modelsByName);
  }
  if (items.kind === TypeReferenceKind.object) {
    return 'Iterable';
  }
  const isLiteral =
    items.kind === TypeReferenceKind.enum || items.kind === TypeReferenceKind.constant;
  return isLiteral ? 'List' : null;
}

/** A list param of a declared model: `Iterable` for an object model, else by what it aliases. */
function findModelListParamHead(
  modelName: string,
  modelsByName: ReadonlyMap<string, IModelDefinition>,
): ListParamHead | null {
  const aliased = modelsByName.get(modelName)?.nonObjectType ?? null;
  if (aliased === null) {
    return 'Iterable';
  }
  const aliasedTypes =
    aliased.kind === TypeReferenceKind.union ? listPythonVariants(aliased) : [aliased];
  return findUnionListParamHead(aliasedTypes, modelsByName);
}

/** The container every variant agrees on, or `null` when they differ or one has none. */
function findUnionListParamHead(
  variants: readonly TypeReference[],
  modelsByName: ReadonlyMap<string, IModelDefinition>,
): ListParamHead | null {
  const heads = new Set(variants.map((variant) => findVariantListParamHead(variant, modelsByName)));
  const [head] = heads;
  return heads.size === 1 && head !== undefined ? head : null;
}

/** One union variant's container: an object or object model `Iterable`, a scalar or literal `List`. */
function findVariantListParamHead(
  variant: TypeReference,
  modelsByName: ReadonlyMap<string, IModelDefinition>,
): ListParamHead | null {
  if (variant.kind === TypeReferenceKind.object) {
    return 'Iterable';
  }
  if (variant.kind === TypeReferenceKind.model) {
    return modelsByName.get(variant.name)?.nonObjectType === null ? 'Iterable' : null;
  }
  const isLiteralOrScalar =
    variant.kind === TypeReferenceKind.primitive ||
    variant.kind === TypeReferenceKind.enum ||
    variant.kind === TypeReferenceKind.constant;
  return isLiteralOrScalar ? 'List' : null;
}

/** A union's variant types, less those excluded from Python. */
function listPythonVariants(union: IUnionTypeReference): TypeReference[] {
  return union.variants
    .filter(({ excludedTargets }) => !excludedTargets.includes(pythonTarget))
    .map(({ type }) => type);
}
