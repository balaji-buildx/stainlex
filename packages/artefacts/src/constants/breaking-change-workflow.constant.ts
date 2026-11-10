import { pythonBaselineTests, typescriptBaselineTests } from '@stainlex/surface';

import type { IBreakingChangeTarget } from '../interfaces/i-breaking-change-target.js';

/** Where the generated workflow sits in an SDK repository. */
export const breakingChangeWorkflowPath = '.github/workflows/detect-breaking-changes.yml';

/** Where the generated script sits in an SDK repository. */
export const breakingChangeScriptPath = 'scripts/detect-breaking-changes';

/**
 * The checkout action, at tag `v6` (`an-py .github/workflows/detect-breaking-changes.yml:18@40155da`,
 * `an-go ...:18@80df704`). UNCONFIRMED for TypeScript: `an-ts` carries `@v6` at line 18 only from a
 * release squash, and its bot-authored origin has `@v4` (task 531, section 1). Every action in the
 * generated workflow is pinned by a tag, which is mutable: the observed files carry no SHA, and
 * pinning by SHA is stainlex's later choice, not made here.
 */
export const checkoutActionReference = 'actions/checkout@v6';

/**
 * The Node setup of the TypeScript job: `actions/setup-node` at tag `v3`, Node 20
 * (`an-ts .github/workflows/detect-breaking-changes.yml:24-26@4368602`, task 531).
 */
export const nodeSetupSteps = `      - uses: actions/setup-node@v3
        with:
          node-version: '20'
`;

/**
 * The Python target: `astral-sh/setup-uv` at tag `v5` with uv 0.10.2, then `uv sync --all-extras`
 * (`an-py ...:23-28@40155da`). The check is stainlex's own, UNCONFIRMED: Stainless runs the SDK's
 * `scripts/lint` (ruff, pyright, mypy, an import check), whereas stainlex runs pyright alone, the
 * command the baseline compile check uses, because mypy excludes the tests.
 */
export const pythonBreakingChangeTarget: IBreakingChangeTarget = {
  setupSteps: `      - uses: astral-sh/setup-uv@v5
        with:
          version: '0.10.2'
      - name: Install dependencies
        run: uv sync --all-extras
`,
  restorePaths: pythonBaselineTests.directories,
  checkCommands: ['uv run python -m pyright'],
};

/**
 * The Go target: `actions/setup-go` at tag `v5` with Go from `go.mod`, and no install step
 * (`an-go ...:23-26@80df704`). The check is `go vet` and a test run that matches no test, so every
 * test file compiles and none runs; the second is Stainless's own (`an-go scripts/lint:7-14@80df704`),
 * the first is the baseline compile check's. `restorePaths` is the glob, not the layout's root:
 * the Go layout's `directories` is `.`, which would restore every file.
 */
export const goBreakingChangeTarget: IBreakingChangeTarget = {
  setupSteps: `      - uses: actions/setup-go@v5
        with:
          go-version-file: ./go.mod
`,
  restorePaths: ['*_test.go'],
  checkCommands: ['go vet ./...', "go test -run '^$' ./..."],
};

/**
 * The TypeScript target: Node first, to which the writer adds the package manager's own steps. The
 * check is the SDK's own `scripts/lint`, as Stainless's is (`an-ts scripts/lint`); the generated one
 * runs `tsc --noEmit`, which includes `tests`. UNCONFIRMED, stainlex's own: the restored path is the
 * whole `tests` directory, where Stainless's script lists eleven test files by hand
 * (`an-ts scripts/detect-breaking-changes:9-22@4368602`).
 */
export const typescriptBreakingChangeTarget: IBreakingChangeTarget = {
  setupSteps: nodeSetupSteps,
  restorePaths: typescriptBaselineTests.directories,
  checkCommands: ['bash ./scripts/lint'],
};
