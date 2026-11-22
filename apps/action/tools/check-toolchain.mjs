// The Node packages a generated workflow installs for the action's checks (M6 task 596, carry 1).
//
// A runner checks out the published action with no `node_modules`, so the packages the TypeScript
// target's lint and test steps run on (tsc, Jest, ts-jest, the `@types` packages, the runtime
// packages a websocket or webhook SDK's check maps to) and Prism, the mock server the tests run
// against, are not beside the bundle. Each workflow that runs a mode with those steps installs them
// with npm into one directory under the runner's temporary directory and names it in
// `STAINLEX_TOOLCHAIN_NODE_MODULES`, which `IToolchain.resolveModulesDirectory` reads and the check
// runner and the mock server search first.
//
// The versions are the exact ones stainlex itself is tested with: each package's resolved version in
// the root importer of `pnpm-lock.yaml`, so they move only when the lockfile does. No install script
// runs (`--ignore-scripts`). This fast path pins the top-level packages only: their transitive
// dependencies resolve from the registry when the step runs. The action's own install, used when no
// step named a toolchain, pins every package through the bundle's npm lockfile (`npm ci`,
// `toolchain-lockfile.mjs`; M6 task 596, fix round 2).
//
// UNCONFIRMED, no pinned read: that a runner's image has npm beside `node`, and has network access to
// the npm registry; `runner.temp`, `$RUNNER_TEMP` and `$GITHUB_ENV`; `$TMPDIR` on a GitLab runner, and
// that every line of a job's `script` runs in one shell, so an `export` reaches the next line.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parse } from 'yaml';

import { toolchainModulesVariable } from '../../../packages/core/src/constants/external-toolchains.constant.ts';
import { checkToolchainDirectoryName as toolchainDirectoryName } from '../src/constants/check-toolchain.constant.ts';

/** The packages, as named in the root `package.json`; their order is the install command's. */
export const checkToolchainPackages = [
  'typescript',
  'jest',
  'ts-jest',
  '@types/jest',
  '@types/node',
  '@types/ws',
  'ws',
  'standardwebhooks',
  '@stoplight/prism-cli',
];

/**
 * Reads each package's exact version from the root importer of the lockfile.
 *
 * @param {string} repositoryRoot the repository root
 * @returns {string[]} `<name>@<version>` specifiers, in {@link checkToolchainPackages} order
 * @throws {Error} when the lockfile's root importer lacks a package: the build stops rather than
 *   render an install command that leaves a check without its toolchain.
 */
export function readCheckToolchainSpecifiers(repositoryRoot) {
  const lockfile = parse(readFileSync(join(repositoryRoot, 'pnpm-lock.yaml'), 'utf8'));
  const rootImporter = lockfile.importers['.'];
  return checkToolchainPackages.map((name) => {
    const entry = rootImporter.devDependencies?.[name] ?? rootImporter.dependencies?.[name];
    if (entry === undefined) {
      throw new Error(`pnpm-lock.yaml's root importer has no ${name}, a check toolchain package.`);
    }
    // A resolved version carries its peers in parentheses: `29.4.15(@babel/core@7.29.7)…`.
    return `${name}@${String(entry.version).split('(')[0]}`;
  });
}

/**
 * The GitHub step that installs the packages and names their directory for the later steps.
 *
 * @param {readonly string[]} specifiers the pinned packages
 * @returns {string[]} the step's lines, indented for a job's `steps:`
 */
export function renderToolchainInstallStep(specifiers) {
  const prefix = `$RUNNER_TEMP/${toolchainDirectoryName}`;
  const script = [
    `npm install --ignore-scripts --no-audit --no-fund --prefix "${prefix}" ${specifiers.join(' ')}`,
    `echo "${toolchainModulesVariable}=${prefix}/node_modules" >> "$GITHUB_ENV"`,
  ].join('\n');
  return [
    `      - name: ${JSON.stringify('Install the stainlex check toolchain')}`,
    `        run: ${JSON.stringify(script)}`,
  ];
}

/**
 * The GitLab script lines that install the packages and name their directory for the next line.
 *
 * @param {readonly string[]} specifiers the pinned packages
 * @returns {string[]} the script lines
 */
export function renderGitlabToolchainScript(specifiers) {
  const prefix = `\${TMPDIR:-/tmp}/${toolchainDirectoryName}`;
  return [
    `npm install --ignore-scripts --no-audit --no-fund --prefix "${prefix}" ${specifiers.join(' ')}`,
    `export ${toolchainModulesVariable}="${prefix}/node_modules"`,
  ];
}
