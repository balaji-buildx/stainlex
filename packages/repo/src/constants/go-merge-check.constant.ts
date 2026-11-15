/**
 * How long one `gofmt` or `go vet` run over a merged Go file may take before it is killed: two
 * minutes, far above a vet of a few packages, so a hung toolchain is a conflict, not a run that
 * never ends.
 */
export const goCheckTimeoutMs = 120_000;

/**
 * The most characters kept of a `gofmt` or `go vet` run's output: enough for a merged file of any
 * SDK (gofmt writes the whole file to stdout) and for a vet failure's lines.
 */
export const goCheckOutputLimitChars = 8_000_000;

/**
 * Variables every Go check of a merge runs with: no module proxy and no toolchain download, so a
 * vet never fetches (P8). A package whose dependencies are not already in the module cache fails
 * the vet, and the merge is a conflict.
 */
export const goCheckEnvironment: Readonly<Record<string, string>> = {
  GOPROXY: 'off',
  GOTOOLCHAIN: 'local',
};

/** Windows finds a program by its `.exe`; `gofmt` is named with it beside `go`. */
export const goExecutableSuffix = process.platform === 'win32' ? '.exe' : '';
