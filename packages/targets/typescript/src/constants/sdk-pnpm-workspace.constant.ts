/**
 * The packages among a generated SDK's dev dependencies (`sdkDevDependencies`) whose install-time
 * build scripts the SDK declines (OD-73).
 *
 * @remarks
 * pnpm 11 fails an install when a dependency has a build script that is neither allowed nor
 * denied, so a fresh clone could not bootstrap (F34 acceptance 5, M2-Q33). `@scarf/scarf`, which
 * `@stoplight/prism-cli` pulls in, is an install-time analytics ping, and an SDK sends no telemetry
 * (P8); stainlex's own `pnpm-workspace.yaml` denies it for the same reason. List only a package
 * the dev dependencies really bring with a build script; strict builds stay on for everything else.
 */
export const sdkDeclinedBuildScriptPackages: readonly string[] = ['@scarf/scarf'];

/**
 * The text of a pnpm SDK's `pnpm-workspace.yaml`: the one place pnpm 11 reads its settings from (it
 * no longer reads the `pnpm` field of `package.json`), holding only the build-script decisions.
 * It has no `packages` list, so the SDK stays a single package.
 */
export const sdkPnpmWorkspace = `# pnpm settings for this SDK. pnpm 11 reads them from this file only.
# Build scripts the dev dependencies do not need are declined, so pnpm's strict default installs
# without asking, and no install-time analytics ping ever runs.
allowBuilds:
${sdkDeclinedBuildScriptPackages.map((name) => `  '${name}': false`).join('\n')}
`;
