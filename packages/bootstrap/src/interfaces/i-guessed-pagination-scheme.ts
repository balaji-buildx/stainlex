import type { PaginationKind } from '@stainlex/sdk-model';

import type { IPaginationFieldGuess } from './i-pagination-field-guess.js';

/**
 * A pagination scheme `init` proposes: one page shape, shared by every list method of that shape.
 */
export interface IGuessedPaginationScheme {
  /** The scheme's name, unique among the proposed schemes: `<type>_page`, then `_2`, `_3`. */
  name: string;
  /** The page type; never `fake_page`. */
  type: PaginationKind;
  /** The query parameters involved, in matcher order. */
  request: IPaginationFieldGuess[];
  /** The response fields involved, in matcher order. */
  response: IPaginationFieldGuess[];
  /** The dotted method paths the scheme fits, for example `accounts.list`, in walk order. */
  methodPaths: string[];
}
