import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';

/**
 * Finds the type a method's inferred response name declares. A paginated method declares no list
 * body: the page class carries it, and an inline item takes the response name (`SkillListResponse`)
 * in its place, as the reference SDKs do (R4; AN `beta/skills/skills.ts:132`, `models.ts:55`).
 *
 * @param method - the method.
 * @returns the method's response type; the item when the method is paginated and its item took the
 *   response name; `null` when the method is paginated and its item is named otherwise (a declared
 *   model) or not at all, so the response name declares nothing.
 */
export const findDeclaredResponseType = (
  method: Pick<IMethodModel, 'responseType' | 'responseTypeName' | 'pagination'>,
): TypeReference | null => {
  const { pagination, responseType, responseTypeName } = method;
  if (pagination === null) {
    return responseType;
  }
  return pagination.itemName !== null && pagination.itemName === responseTypeName
    ? pagination.itemType
    : null;
};
