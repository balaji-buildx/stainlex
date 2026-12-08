/**
 * The limit of a spec whose Go command compiles (`go run`, `go vet`, `go test`), shared by every
 * package's Go specs.
 *
 * @remarks
 * On a cold Go build cache (a new machine, a new Go) the first such command compiles the
 * standard-library packages it imports. Measured on 2026-11-13 on an idle Windows machine: the Go
 * surface reader's first `go run` took 23 s, and `go vet` over the generated client-core SDK 55 s. A
 * loaded machine has pushed that past the unit project's 90 s (116 s, M4 task 326), so the work is
 * genuinely slow, not starved (M4 task 327). 300 s is the Go reader's own cold-cache limit
 * (`programTimeoutMs`); on a warm cache each command takes a few seconds.
 */
export const goColdBuildTimeoutMs = 300_000;
