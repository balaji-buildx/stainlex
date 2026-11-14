import {
  type IMethodModel,
  ResponseKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

/**
 * Says whether a response type is written as a `TypeAlias` module of its own: a list
 * (`H types/workspace_search_response.py:10@9be4f05`, `List[Message]`) or a map with no properties
 * (`H types/workspaces/peer_working_representation_response.py:8@9be4f05`, `Dict[str, object]`),
 * neither nullable. Every other type that is not a declared model stays refused: no pinned
 * generated Python SDK shows a scalar, union, inline-object or nullable response alias.
 */
function isAliasedType(responseType: TypeReference): boolean {
  const isMap =
    responseType.kind === TypeReferenceKind.object &&
    responseType.properties.length === 0 &&
    responseType.additionalProperties !== null;
  return !responseType.isNullable && (responseType.kind === TypeReferenceKind.array || isMap);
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
