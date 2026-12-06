import {
  observedCheckoutActionReference,
  observedSetupGoActionReference,
} from '@stainlex/writer-kit';

/**
 * `scripts/bootstrap` after the Homebrew step: tidy the module, which resolves `go.sum` on the user's
 * machine, so none is written (`O scripts/bootstrap:22-24@f279718`, `A scripts/bootstrap:36-38@80df704`;
 * M5 plan decision 10).
 */
export const goBootstrapLines: readonly string[] = [
  'echo "==> Installing Go dependencies…"',
  '',
  'go mod tidy -e',
];

/** `scripts/format` after the opening (`O scripts/format:7-8@f279718`, `K scripts/format:7-8@4b86a0d`). */
export const goFormatLines: readonly string[] = ['echo "==> Running gofmt -s -w"', 'gofmt -s -w .'];

/**
 * `scripts/lint` after the opening: build every package, then compile every test without running one
 * (`O scripts/lint:7-11@f279718`). K's older script stops after the build (`K scripts/lint:7-8@4b86a0d`);
 * A also builds its `examples/` module, which stainlex does not write.
 */
export const goLintLines: readonly string[] = [
  'echo "==> Running Go build"',
  'go build ./...',
  '',
  'echo "==> Checking tests compile"',
  'go test -run=^$ ./...',
];

/**
 * The test run of `scripts/test`, after the mock prelude (`O scripts/test:61-62@f279718`): every
 * package's tests, with the script's own arguments passed on.
 */
export const goTestRunLines: readonly string[] = ['echo "==> Running tests"', 'go test ./... "$@"'];

/**
 * One job's head: its name, its runner and the setup every job shares, Go from `go.mod`.
 *
 * @param name - the job's name.
 * @returns the lines.
 */
const renderJobHead = (name: string): string[] => [
  `  ${name}:`,
  `    name: ${name}`,
  '    runs-on: ubuntu-latest',
  '    steps:',
  `      - uses: ${observedCheckoutActionReference}`,
  `      - uses: ${observedSetupGoActionReference}`,
  '        with:',
  '          go-version-file: ./go.mod',
  '',
];

/**
 * Renders `.github/workflows/ci.yml`: a `lint` job that runs `./scripts/lint`, and a `test` job that runs
 * `./scripts/bootstrap` then `./scripts/test`, each on Go read from `go.mod` with no version matrix
 * (go-output-observed-v1, "CI": H `.github/workflows/ci.yml:1-90@8dd4897`, K `ci.yml:14-42@4b86a0d`, read
 * in the M4 recon; no pinned cache holds the file).
 *
 * @remarks
 * - No hosted job is written (P8): not the `build` job, which runs only in the hosted generator's
 *   repositories and uploads a tarball with an OIDC token (`scripts/utils/upload-artifact.sh`), and not
 *   the hosted runner it picks there. `ubuntu-latest` is the runner the observed file picks elsewhere.
 * - UNCONFIRMED, stainlex's own, as the recon recorded only the jobs, the setup and the steps: the
 *   triggers, the step names, and the action references, which are the tags the pinned Go
 *   breaking-change workflow carries (`an-go .github/workflows/detect-breaking-changes.yml:18,24-26@80df704`),
 *   where the newer `ci.yml` template pins each action by a SHA the recon did not record.
 * - The scripts are called directly, as the observed file does: they are written executable.
 *
 * @returns the lines.
 */
export const renderGoCiWorkflowLines = (): string[] => [
  'name: CI',
  'on:',
  '  push:',
  '  pull_request:',
  '',
  'jobs:',
  ...renderJobHead('lint'),
  '      - name: Run lints',
  '        run: ./scripts/lint',
  '',
  ...renderJobHead('test'),
  '      - name: Bootstrap',
  '        run: ./scripts/bootstrap',
  '',
  '      - name: Run tests',
  '        run: ./scripts/test',
];
