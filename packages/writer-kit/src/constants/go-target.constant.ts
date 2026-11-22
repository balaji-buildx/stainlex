/**
 * The target name the Go writer answers to under `targets` in `stainless.yml`, and names in the
 * findings it raises. It is declared in writer-kit because the Go AST merge in `@stainlex/repo`
 * (F37) settles `.go` conflicts only for a Go target, and repo cannot import the Go target; the Go
 * target re-exports it.
 */
export const goTarget = 'go';
