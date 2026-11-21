import {
  type IMethodModel,
  PrimitiveKind,
  ResponseKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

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
 * Says whether a response type is a map of anything: an object with no properties, no composition
 * and schema-less additional values, the one map H writes as an alias
 * (`H types/workspaces/peer_working_representation_response.py:8@9be4f05`, `Dict[str, object]`,
 * from `additionalProperties: true`). A map of anything else (`Dict[str, int]`, a map of models) is
 * refused (UNCONFIRMED).
 */
function isMapOfAnything(responseType: TypeReference): boolean {
  if (responseType.kind !== TypeReferenceKind.object) {
    return false;
  }
  const { additionalProperties: values } = responseType;
  const isComposed =
    responseType.composedModels.length > 0 || responseType.unmergedTypes.length > 0;
  return (
    responseType.properties.length === 0 &&
    !isComposed &&
    values?.kind === TypeReferenceKind.primitive &&
    values.primitive === PrimitiveKind.unknown &&
    !values.isNullable
  );
}

/**
 * Says whether a response type is written as a `TypeAlias` module of its own: a list whose item
 * `isAliasedListItem` admits, or a map `isMapOfAnything` admits, neither nullable. A plain string
 * or a schema-less response is written inline instead (`ResourceMethodPartsService`). Every other
 * type that is not a declared model stays refused: the pinned SDKs write no union, inline-object,
 * nullable or other scalar response, and their one scalar, `cast_to=str`
 * (`P resources/files.py:363@5e36cd3`), is not an alias.
 */
function isAliasedType(responseType: TypeReference): boolean {
  const isList =
    responseType.kind === TypeReferenceKind.array && isAliasedListItem(responseType.items);
  return !responseType.isNullable && (isList || isMapOfAnything(responseType));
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
  const isPlainJson =
    method.responseKind === ResponseKind.json &&
    method.streaming === null &&
    method.pagination === null &&
    method.responseEnvelopeProperty === null;
  if (!isPlainJson || responseType === null || !isAliasedType(responseType)) {
    return null;
  }
  return responseTypeName;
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
