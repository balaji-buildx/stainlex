import { typescriptTarget } from '@stainlex/config';

/**
 * The targets `init` writes into the config it proposes (F9), by name: an allow-list, not the shipped
 * writers.
 *
 * @remarks
 * Python is shipped (task 520-P) but left out: it refuses shapes `init` guesses from a real spec, so
 * the Petstore would not build with zero Errors (F9 acceptance 1). Task 520-P-init wrote the two the
 * pins compose (a camelCase body field, a map-of-scalars response); 12 Errors remain from shapes no
 * pinned Python SDK shows (an integer positional path parameter, a `$shared` params twin, an alias
 * on a formatted value, a path parameter named like a body field), each owned by F22. Python joins
 * this list once F22 writes them. Go is shipped (task 520-G) and left out for the same reason: the
 * Petstore with Go enabled measured 15 `Unsupported/NotYetWritten` Errors on v1 (the default surface)
 * and 21 on v2 (2026-12-06), from shapes no pinned Go SDK shows (an integer path parameter, a header
 * parameter, a form body, a map-of-scalars response, a shared model on v1), each owned by F23. Go
 * would also need a module path, which `init` cannot take from a spec without inventing it.
 * Stainlex's own choice, UNCONFIRMED against Stainless.
 */
export const initTargets: readonly string[] = [typescriptTarget];
