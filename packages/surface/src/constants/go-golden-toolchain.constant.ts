/**
 * The Go toolchain the Go surface reader's golden hashes are generated and checked with, as `go env
 * GOVERSION` prints it.
 *
 * @remarks
 * The reader prints type text with `go/printer`, whose output can differ between Go releases, so a
 * golden holds only for this version (F41 note, 2026-11-11). The reader itself runs on whatever `go`
 * `IToolchain` resolves; one run reads a base and a head with that one toolchain.
 */
export const goGoldenToolchainVersion = 'go1.27.3';
