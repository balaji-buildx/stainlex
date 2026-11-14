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
 * Says whether a response type is written as a `TypeAlias` module of its own: a list whose item
 * `isAliasedListItem` admits, or a map with no properties
 * (`H types/workspaces/peer_working_representation_response.py:8@9be4f05`, `Dict[str, object]`),
 * neither nullable. Every other type that is not a declared model stays refused: no pinned
 * generated Python SDK shows a scalar, union, inline-object or nullable response alias.
 */
function isAliasedType(responseType: TypeReference): boolean {
  const isList =
    responseType.kind === TypeReferenceKind.array && isAliasedListItem(responseType.items);
  const isMap =
    responseType.kind === TypeReferenceKind.object &&
    responseType.properties.length === 0 &&
    responseType.additionalProperties !== null;
  return !responseType.isNullable && (isList || isMap);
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
