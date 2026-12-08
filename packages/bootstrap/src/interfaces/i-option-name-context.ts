import type { IAuthGuessInput } from './i-auth-guess-input.js';

/**
 * What naming a client option needs beyond the options already named.
 */
export interface IOptionNameContext {
  /** The run's input, whose `isClientOptionNameFree` says which names a target's client already uses. */
  input: IAuthGuessInput;
  /** The names of every security scheme in the spec. */
  schemeNames: readonly string[];
}
