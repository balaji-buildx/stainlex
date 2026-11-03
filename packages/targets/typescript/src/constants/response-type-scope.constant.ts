import { TypePosition } from '../enums/type-position.enum.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';

/**
 * The scope of a type written where the API returns it and no declared model is looked up: the
 * default of `TypeDeclarationService.renderType`, and the scope of a response type's declaration.
 *
 * @remarks
 * A response writes every model by its own name, so it needs no definition. A declaration that
 * extends or requires models builds its scope from the SDK model instead
 * (`TypePositionService.buildScope`).
 */
export const responseTypeScope: ITypeScope = {
  position: TypePosition.response,
  definitions: new Map(),
};
