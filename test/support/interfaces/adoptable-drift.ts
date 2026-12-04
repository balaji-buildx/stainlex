/**
 * The drift a scripted adoptable repository's G0 carries over stainlex's own output:
 * `scaffolding`, a hosted line in `scripts/mock` adoption accepts; `conflict`, the same line also
 * edited by the customer, so D conflicts with custom code; `internal`, an unexported constant in an
 * internal helper, which only the parity checks can accept.
 */
export type AdoptableDrift = 'scaffolding' | 'conflict' | 'internal';
