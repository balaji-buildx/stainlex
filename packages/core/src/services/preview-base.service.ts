import { RevisionNotFoundException } from '@stainlex/repo';

import { PreviewBaseNotFoundException } from '../exceptions/preview-base-not-found.exception.js';
import type { IConfiguredReleaseBranch } from '../interfaces/i-configured-release-branch.js';
import type { IPreviewBaseParts } from '../interfaces/i-preview-base-parts.js';
import type { IPreviewRequest } from '../interfaces/i-preview-request.js';

/** What a preview compares with when the config names no release branch. */
const defaultBaseRevision = 'origin/HEAD';

/** The targets whose `publish.release.branch` the config types, in the order they are read. */
const releaseBranchTargets = ['typescript', 'python', 'go'] as const;

/**
 * Finds the base `stainlex preview` compares the working tree with when `--base` is not given (F40,
 * F42): the merge base of `HEAD` and the branch the repository releases from.
 *
 * @remarks
 * - The branch is, in order: `targets.<target>.publish.release.branch` from the config (the first
 *   target that sets it, `typescript`, `python`, then `go`), then `origin/HEAD`. Neither is guessed
 *   past: when the one found is missing from the repository or shares no history with `HEAD`, the
 *   run is refused with a hint to pass `--base`, and the next step is not tried. F38 names
 *   `publish.release.branch` as the release target's first source; reading it for the preview base,
 *   and the `origin/HEAD` fallback, are stainlex's own choices, UNCONFIRMED against Stainless.
 * - Only the key is read, not `resolveReleaseBranch`'s whole order: a preview runs in the config's
 *   repository, where `production_repo`'s `#branch` and `main` name nothing (they are the SDK
 *   repository's), and its own default branch is `origin/HEAD`.
 * - An invalid config reads as no branch; the diff that follows reports its findings.
 */
export class PreviewBaseService {
  /**
   * @param parts - git, the config module and the diagnostics module.
   */
  constructor(private readonly parts: IPreviewBaseParts) {}

  /**
   * Finds where `HEAD` left the release branch.
   *
   * @param request - where stainlex was run, and the config and spec overrides.
   * @returns the merge base's commit hash.
   * @throws PreviewBaseNotFoundException when the release branch is missing or shares no history
   *   with `HEAD`.
   * @throws DomainException when the config cannot be found or read.
   */
  async resolveBase(request: IPreviewRequest): Promise<string> {
    const { git } = this.parts;
    const repositoryPath = await git.resolveTopLevel(request.startDirectory);
    const configured = this.readConfiguredBranch(request);
    const revision = configured?.branch ?? defaultBaseRevision;
    const mergeBase = await this.findMergeBase(repositoryPath, revision);
    if (mergeBase === null) {
      throw new PreviewBaseNotFoundException(
        repositoryPath,
        revision,
        configured?.source ?? defaultBaseRevision,
      );
    }
    return mergeBase;
  }

  /**
   * Reads the release branch from the config.
   *
   * @returns the branch and the key path it came from, or `null` when no target sets one.
   */
  private readConfiguredBranch(request: IPreviewRequest): IConfiguredReleaseBranch | null {
    const { workspaceDiscoveryService, configLoaderService, configValidationService } =
      this.parts.configModule;
    const collector = this.parts.diagnosticsModule.createCollector();
    const workspace = workspaceDiscoveryService.discover(request, collector);
    const config = configValidationService.validate(
      configLoaderService.load(workspace.configPath, collector),
      collector,
    );
    for (const target of releaseBranchTargets) {
      const branch = config?.targets?.[target]?.publish?.release?.branch;
      if (branch !== undefined) {
        return { branch, source: `targets.${target}.publish.release.branch` };
      }
    }
    return null;
  }

  /**
   * Finds the merge base, reading a revision the repository lacks as no merge base.
   *
   * @returns the merge base's commit hash, or `null`.
   */
  private async findMergeBase(repositoryPath: string, revision: string): Promise<string | null> {
    try {
      return await this.parts.git.history.findMergeBase(repositoryPath, 'HEAD', revision);
    } catch (error) {
      if (error instanceof RevisionNotFoundException) {
        return null;
      }
      throw error;
    }
  }
}
