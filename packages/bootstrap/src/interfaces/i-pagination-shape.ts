import type { PaginationKind } from '@stainlex/sdk-model';

import type { IPaginationFieldGuess } from './i-pagination-field-guess.js';

/**
 * The page shape a `list` method fits: its type and the fields that carry each purpose.
 */
export interface IPaginationShape {
  kind: PaginationKind;
  request: IPaginationFieldGuess[];
  response: IPaginationFieldGuess[];
}
