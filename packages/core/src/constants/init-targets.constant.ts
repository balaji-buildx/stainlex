import { typescriptTarget } from '@stainlex/config';

/**
 * The targets `init` writes into the config it proposes (F9), by name: an allow-list, not the shipped
 * writers.
 *
 * @remarks
 * Python is shipped (task 520-P) but left out: it refuses shapes `init` guesses from a real spec (a
 * non-string positional path parameter, a camelCase parameter name, a `$shared` params twin, a
 * non-model response, a parameter-name clash), so the Petstore would not build with zero Errors
 * (F9 acceptance 1). The task `520-P-init` (owner F22 and F9) adds Python once F22 writes those shapes.
 * Stainlex's own choice, UNCONFIRMED against Stainless.
 */
export const initTargets: readonly string[] = [typescriptTarget];
