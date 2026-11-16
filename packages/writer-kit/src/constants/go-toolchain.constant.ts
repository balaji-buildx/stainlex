/**
 * The target name the Go writer answers to under `targets` in `stainless.yml`, and names in the
 * findings it raises. It is declared here, beside the Go toolchain, because the Go AST merge in
 * `@stainlex/repo` (F37) settles `.go` conflicts only for a Go target, and repo cannot import the Go
 * target; the Go target re-exports it.
 */
export const goTarget = 'go';

/**
 * The Go toolchain stainlex's Go output is checked with, as `go env GOVERSION` prints it.
 *
 * @remarks
 * - The Go surface reader prints type text with `go/printer`, whose output can differ between Go
 *   releases, so a golden holds only for this version (F41 note, 2026-11-11). The reader itself runs
 *   on whatever `go` `IToolchain` resolves; one run reads a base and a head with that one toolchain.
 * - The Go AST merge (F37, M6 task 563) formats a merged file with this version's `gofmt` only, so
 *   the merged bytes never depend on the machine (P3).
 * - CI installs the same version (`.github/actions/setup-toolchains/action.yml`).
 */
export const goGoldenToolchainVersion = 'go1.27.3';

/**
 * Variables every `go` command stainlex runs gets on top of its environment, so the command never
 * reaches the network or a toolchain the user did not install: `GOPROXY=off` makes a module download
 * impossible, `GOTOOLCHAIN=local` stops `go` fetching another toolchain, `GOWORK=off` ignores any
 * workspace above the directory, and `CGO_ENABLED=0` needs no C compiler.
 */
export const goOfflineEnvironment: Readonly<Record<string, string>> = {
  GOPROXY: 'off',
  GOTOOLCHAIN: 'local',
  GOWORK: 'off',
  CGO_ENABLED: '0',
};
