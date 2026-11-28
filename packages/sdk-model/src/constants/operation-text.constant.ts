import type { IOpenApiOperation } from '@stainlex/openapi';

import type { IMethodModel } from '../interfaces/i-method-model.js';

/**
 * Reads an operation's own text for its method: its `summary` and its `description`, which a target
 * writer's method docs are written from (the Python method docstrings, task 432-M).
 *
 * @param operation - the operation, as the spec writes it.
 * @returns the two, each `null` when the operation has none.
 */
export const readOperationText = (
  operation: IOpenApiOperation,
): Pick<IMethodModel, 'summary' | 'description'> => ({
  summary: operation.summary ?? null,
  description: operation.description ?? null,
});
