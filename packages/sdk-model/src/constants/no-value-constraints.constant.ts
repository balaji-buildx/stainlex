import type { IValueConstraintsModel } from '../interfaces/i-value-constraints-model.js';

/**
 * The constraints of a scalar that states none, so a reader needs no `null` check on the model.
 */
export const noValueConstraints: IValueConstraintsModel = {
  minimum: null,
  maximum: null,
  isMinimumExclusive: false,
  isMaximumExclusive: false,
  minLength: null,
  maxLength: null,
  pattern: null,
};
