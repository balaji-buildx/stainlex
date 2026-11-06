import type { TypeReference } from '@stainlex/sdk-model';

import type { ITypeScope } from './i-type-scope.js';

/**
 * What writing a union needs from the type writer: writing each variant's type.
 *
 * @remarks
 * Passed per call, so `LiteralTypeService`, which `TypeDeclarationService` uses, does not depend on
 * the type writer that uses it.
 */
export interface ITypeRenderer {
  /**
   * Writes a type reference as a TypeScript type expression.
   *
   * @param reference - the type to write.
   * @param scope - where the type is written, which says what a model is written as.
   * @returns the expression, with its `| null` when it is nullable.
   */
  renderType(reference: TypeReference, scope: ITypeScope): string;
}
