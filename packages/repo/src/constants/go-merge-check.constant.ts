import { goOfflineEnvironment } from '@stainlex/writer-kit';

/**
 * How long one `go` or `gofmt` run of the Go merge may take before it is killed: two minutes, far
 * above a vet of a few packages, so a hung toolchain is a conflict, not a run that never ends.
 */
export const goCheckTimeoutMs = 120_000;

/**
 * The most characters kept of a `go` or `gofmt` run's output: enough for a merged file of any SDK
 * (gofmt writes the whole file to stdout), a `go list -json` of its packages, and a vet failure.
 */
export const goCheckOutputLimitChars = 8_000_000;

/**
 * The environment of every `go` and `gofmt` run of the Go merge (F37, M6 task 563), over
 * stainlex's own, pinned so the verdict never depends on the machine (P3):
 *
 * - offline (`goOfflineEnvironment`): a package whose dependencies are not already in the module
 *   cache fails, and the merge is a conflict;
 * - `GOFLAGS` empty and `GOENV=off`, so neither a user's flags (`-tags`, `-mod`) nor a `go env -w`
 *   setting reaches the check, and `go` never rewrites `go.mod` or `go.sum`;
 * - one target platform, `linux`/`amd64`, never the host's or an inherited `GOOS`/`GOARCH`: a merged
 *   file whose build constraints exclude it there is never vetted, so it is a conflict on every
 *   host alike. The platform is stainlex's own choice, UNCONFIRMED against Stainless.
 */
export const goMergeEnvironment: Readonly<Record<string, string>> = {
  ...goOfflineEnvironment,
  GOFLAGS: '',
  GOENV: 'off',
  GOOS: 'linux',
  GOARCH: 'amd64',
};
