import {
  type IMethodModel,
  PrimitiveKind,
  ResponseKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { findScalarAnnotation } from './written-primitives.constant.js';

/**
 * Says whether a list response's item is one a pinned SDK shows in a response alias: a declared
 * model (`H types/workspace_search_response.py:10@9be4f05`, `List[Message]`) or a plain string
 * (lumaai-python `types/generations/concept_list_response.py:8@6360134`, `List[str]`; lumaai is a
 * tier-A reference, `reference-sdks-v2.md` section 8, ON-26, and the file carries the generated-file
 * banner, Appendix A). Any other item (another scalar, a list, a map, a union, an inline object, a
 * nullable item) is refused (UNCONFIRMED).
 */
function isAliasedListItem(items: TypeReference): boolean {
  const isString =
    items.kind === TypeReferenceKind.primitive &&
    items.primitive === PrimitiveKind.string &&
    items.format === null;
  return !items.isNullable && (items.kind === TypeReferenceKind.model || isString);
}

/**
 * Says whether a response type is a map the writer aliases: an object with no properties, no
 * composition and values that are schema-less, the one map H writes as an alias
 * (`H types/workspaces/peer_working_representation_response.py:8@9be4f05`, `Dict[str, object]`,
 * from `additionalProperties: true`), or a scalar (`Dict[str, int]` for the Petstore's
 * `getInventory`): H's map alias composed with the scalar annotation (`findScalarAnnotation`), which
 * no pinned SDK shows as a response (task 520-P-init, UNCONFIRMED). A string value with a format, a
 * nullable value and a map of models or of anything else stay refused (UNCONFIRMED).
 */
function isAliasedMap(responseType: TypeReference): boolean {
  if (responseType.kind !== TypeReferenceKind.object) {
    return false;
  }
  const { additionalProperties: values } = responseType;
  const isComposed =
    responseType.composedModels.length > 0 || responseType.unmergedTypes.length > 0;
  return (
    responseType.properties.length === 0 &&
    !isComposed &&
    values !== null &&
    (isSchemaLess(values) || isPlainScalar(values))
  );
}

/** Says whether a map's values are schema-less and not nullable, written `object`. */
function isSchemaLess(values: TypeReference): boolean {
  return (
    values.kind === TypeReferenceKind.primitive &&
    values.primitive === PrimitiveKind.unknown &&
    !values.isNullable
  );
}

/** Says whether a map's values are a scalar written as itself: not nullable, a string with no format. */
function isPlainScalar(values: TypeReference): boolean {
  return (
    values.kind === TypeReferenceKind.primitive &&
    findScalarAnnotation(values) !== null &&
    (values.primitive !== PrimitiveKind.string || values.format === null)
  );
}

/**
 * Says whether a response type is written as a `TypeAlias` module of its own: a list whose item
 * `isAliasedListItem` admits, or a map `isAliasedMap` admits, neither nullable. A plain string
 * or a schema-less response is written inline instead (`ResourceMethodPartsService`). Every other
 * type that is not a declared model stays refused: the pinned SDKs write no union, inline-object,
 * nullable or other scalar response, and their one scalar, `cast_to=str`
 * (`P resources/files.py:363@5e36cd3`), is not an alias.
 */
function isAliasedType(responseType: TypeReference): boolean {
  const isList =
    responseType.kind === TypeReferenceKind.array && isAliasedListItem(responseType.items);
  return !responseType.isNullable && (isList || isAliasedMap(responseType));
}

/**
 * Finds the name of the `TypeAlias` a method's response is read as (M5a task 436): its inferred
 * `responseTypeName`, for a plain JSON response, not streamed, paginated or enveloped, whose type
 * `isAliasedType` admits. The alias lives in `types/<snake name>.py`, which `types/__init__.py`
 * re-exports (`H types/__init__.py:11@9be4f05`); the method returns it and passes it as `cast_to`
 * (`H resources/workspaces/workspaces.py:54,298,334@9be4f05`).
 *
 * @param method - the method.
 * @returns the alias name, or `null` when the response is not written as an alias.
 */
export function findResponseAliasName(method: IMethodModel): string | null {
  const { responseType, responseTypeName } = method;
  const isPlainJson = isPlainJsonResponse(method) && method.pagination === null;
  if (!isPlainJson || responseType === null || !isAliasedType(responseType)) {
    return null;
  }
  return responseTypeName;
}

/**
 * Finds the name of the class a method's response is read as when it is an inline object (M5a task
 * 477): its inferred `responseTypeName`, for a plain JSON response, not streamed, paginated or
 * enveloped, whose type is a non-nullable object of properties, with no map of other properties, no
 * part an object cannot merge, and at most one composed model. The class lives in
 * `types/<snake name>.py`, extends the composed model (`O types/current_time_retrieve_response.py:9,26@b90fe1f`,
 * `ResponseWrapper`; every OneBusAway response) or `BaseModel` when it composes none
 * (`H types/workspaces/peer_chat_response.py:8@9be4f05`, an inline object of the pinned honcho spec
 * `d0fe5dad`, the non-streaming branch of `peers.chat`, `cast_to` at `H resources/workspaces/peers/peers.py:282`;
 * `A types/beta/skill_create_response.py:10@40155da` corroborates), and the method returns it (`O resources/current_time.py:17,51,58@b90fe1f`). Two composed
 * models, which a class would extend together, are refused (UNCONFIRMED): no pinned SDK shows one.
 *
 * @param method - the method.
 * @returns the class name, or `null` when the response is not written as such a class.
 */
export function findResponseClassName(method: IMethodModel): string | null {
  const isPlainJson = isPlainJsonResponse(method) && method.pagination === null;
  return isPlainJson && isClassObject(method.responseType) ? method.responseTypeName : null;
}

/**
 * Says whether a response type is an object `findResponseClassName` writes as a class: not
 * nullable, of properties, with no map of other properties, no part an object cannot merge and at
 * most one composed model.
 */
function isClassObject(responseType: TypeReference | null): boolean {
  return (
    responseType?.kind === TypeReferenceKind.object &&
    !responseType.isNullable &&
    responseType.properties.length > 0 &&
    responseType.additionalProperties === null &&
    responseType.unmergedTypes.length === 0 &&
    responseType.composedModels.length <= 1
  );
}

/**
 * Finds the class a paginated method's inline-object item is written as: the method's inferred
 * response name, which the SDK model gives the item (`IMethodPaginationModel.itemName`), in its own
 * `types/` module, as A writes `SkillListResponse` (`A types/beta/skill_list_response.py:10@40155da`)
 * and pages it (`A resources/beta/skills/skills.py:211@40155da`; M7 parity round 1). The item is an
 * object `findResponseClassName` would write as a class.
 *
 * @param method - the method.
 * @returns the class name, or `null` when the method is not paginated or its item is no such object.
 */
export function findPageItemClassName(method: IMethodModel): string | null {
  const { pagination } = method;
  const isInlineItem = pagination !== null && isClassObject(pagination.itemType);
  return isInlineItem ? pagination.itemName : null;
}

/**
 * Finds the name of the `types/` module type a method's response is read as: its alias
 * (`findResponseAliasName`), its class (`findResponseClassName`) or its page item's class
 * (`findPageItemClassName`).
 *
 * @param method - the method.
 * @returns the type's name, or `null` when the response has no module of its own.
 */
export function findResponseModuleTypeName(method: IMethodModel): string | null {
  return (
    findResponseAliasName(method) ?? findResponseClassName(method) ?? findPageItemClassName(method)
  );
}

/**
 * Says whether a method's response is JSON, read whole: not streamed and not enveloped.
 *
 * @param method - the method.
 * @returns `true` for a plain JSON response.
 */
function isPlainJsonResponse(method: IMethodModel): boolean {
  return (
    method.responseKind === ResponseKind.json &&
    method.streaming === null &&
    method.responseEnvelopeProperty === null
  );
}

/**
 * Finds the Python type of a plain JSON response that is a scalar a pinned SDK writes: `object` for
 * one of no schema (`H resources/workspaces/webhooks.py:108,135@9be4f05`), `str` for a string of no
 * format (`P resources/files.py:339,363@5e36cd3`, async `:693,717`). Any other scalar is refused
 * (`ResourceMethodPartsService`).
 *
 * @param method - the method.
 * @returns the type, or `null` for any other response.
 */
export function findScalarResponseText(method: IMethodModel): string | null {
  const { responseType } = method;
  if (!isPlainJsonResponse(method) || responseType?.kind !== TypeReferenceKind.primitive) {
    return null;
  }
  const isPlainString =
    responseType.primitive === PrimitiveKind.string && responseType.format === null;
  if (responseType.isNullable) {
    return null;
  }
  if (isPlainString) {
    return 'str';
  }
  return responseType.primitive === PrimitiveKind.unknown ? 'object' : null;
}
