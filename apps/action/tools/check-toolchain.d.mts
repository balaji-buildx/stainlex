/** The Node packages a generated workflow installs for the action's checks, as the root `package.json` names them. */
export const checkToolchainPackages: readonly string[];

/**
 * Reads each check toolchain package's exact version from the root importer of `pnpm-lock.yaml`.
 *
 * @throws Error when the root importer lacks one.
 */
export function readCheckToolchainSpecifiers(repositoryRoot: string): string[];

/** The GitHub step that installs the packages and names their directory for the later steps. */
export function renderToolchainInstallStep(specifiers: readonly string[]): string[];

/** The GitLab script lines that install the packages and name their directory for the next line. */
export function renderGitlabToolchainScript(specifiers: readonly string[]): string[];
