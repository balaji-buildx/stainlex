import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

import { releaseManagedPaths } from '../constants/custom-code-invariant.constant.js';
import type { ICustomCodeInvariantOutcome } from '../interfaces/i-custom-code-invariant-outcome.js';
import type { ICustomCodeInvariantRequest } from '../interfaces/i-custom-code-invariant-request.js';
import type { IHunkFingerprint } from '../interfaces/i-hunk-fingerprint.js';
import type { GitRepositoryService } from './git-repository.service.js';

/**
 * Checks F37's promise, `generated..next == custom code`, after an integration (M6 design §3.2.6;
 * M7's adopt reuses it).
 *
 * @remarks
 * A literal `git diff generated..next` fails once a release has edited the changelog, so the check
 * compares the custom-code patch before the integration, `diff(G_prev, I)`, with the one after it,
 * `diff(G_new, I')`: the same hunks, found by `git patch-id --stable`, which ignores line numbers
 * and whitespace. Paths the release process edits are left out. A hunk the AST merge or a human
 * resolved has a new patch by design, so its path is listed and exempt. Path-level exemption and
 * the exclusion list are stainlex's own choices, UNCONFIRMED against Stainless.
 */
export class CustomCodeInvariantService {
  /**
   * @param git - reads the diffs and resets the branches.
   */
  constructor(private readonly git: GitRepositoryService) {}

  /**
   * Compares the custom code before and after an integration.
   *
   * @param request - the branches, their tips before the integration, the extra release-managed
   *   paths and the resolved paths.
   * @param collector - receives `Repo/CustomCodeChanged` (Fatal) when the custom code changed.
   * @returns whether it held, the paths that broke it, and the exempt paths whose hunks differed.
   *   When it did not hold, both local branches are already reset to their previous commits, and
   *   nothing was pushed.
   * @throws RevisionNotFoundException when a branch or a previous commit is missing.
   * @throws GitCommandFailedException when git cannot run, or a branch to reset is checked out or
   *   moved meanwhile.
   */
  async check(
    request: ICustomCodeInvariantRequest,
    collector: DiagnosticCollector,
  ): Promise<ICustomCodeInvariantOutcome> {
    const { repositoryPath, generatedBranch, integratedBranch } = request;
    const [newGenerated, newIntegrated] = await Promise.all([
      this.git.resolveRevision(repositoryPath, `refs/heads/${generatedBranch}`),
      this.git.resolveRevision(repositoryPath, `refs/heads/${integratedBranch}`),
    ]);
    const excluded = [...new Set([...releaseManagedPaths, ...request.releaseManagedPaths])];
    const [before, after] = await Promise.all([
      this.git.fingerprintHunks(
        repositoryPath,
        request.previousGenerated,
        request.previousIntegrated,
        excluded,
      ),
      this.git.fingerprintHunks(repositoryPath, newGenerated, newIntegrated, excluded),
    ]);
    const differing = this.findDifferingPaths(before, after);
    const exemptPaths = differing.filter((path) => request.resolvedPaths.includes(path));
    const changedPaths = differing.filter((path) => !request.resolvedPaths.includes(path));
    if (changedPaths.length === 0) {
      return { isHeld: true, changedPaths, exemptPaths };
    }
    await this.git.resetBranch(
      repositoryPath,
      integratedBranch,
      newIntegrated,
      request.previousIntegrated,
    );
    await this.git.resetBranch(
      repositoryPath,
      generatedBranch,
      newGenerated,
      request.previousGenerated,
    );
    this.raiseChanged(collector, request, changedPaths);
    return { isHeld: false, changedPaths, exemptPaths };
  }

  /**
   * Finds the paths whose hunks are not the same set before and after.
   *
   * @param before - the hunks of `diff(G_prev, I)`.
   * @param after - the hunks of `diff(G_new, I')`.
   * @returns the paths, sorted, whose hunk ids differ as multisets.
   */
  private findDifferingPaths(
    before: readonly IHunkFingerprint[],
    after: readonly IHunkFingerprint[],
  ): readonly string[] {
    const beforeByPath = this.groupByPath(before);
    const afterByPath = this.groupByPath(after);
    const paths = new Set([...beforeByPath.keys(), ...afterByPath.keys()]);
    return [...paths]
      .filter((path) => beforeByPath.get(path) !== afterByPath.get(path))
      .sort((left, right) => (left < right ? -1 : 1));
  }

  /**
   * Gives each path one comparable string: its hunk ids, sorted, joined.
   *
   * @param fingerprints - the hunks.
   * @returns the string for each path that has a hunk.
   */
  private groupByPath(fingerprints: readonly IHunkFingerprint[]): ReadonlyMap<string, string> {
    const idsByPath = new Map<string, string[]>();
    for (const { path, patchId } of fingerprints) {
      idsByPath.set(path, [...(idsByPath.get(path) ?? []), patchId]);
    }
    return new Map([...idsByPath].map(([path, ids]) => [path, ids.sort().join(',')]));
  }

  /**
   * Raises the Fatal that the custom code changed, naming the paths.
   *
   * @param collector - receives the diagnostic.
   * @param request - names the branches that were reset.
   * @param changedPaths - the paths whose custom hunks changed.
   */
  private raiseChanged(
    collector: DiagnosticCollector,
    request: ICustomCodeInvariantRequest,
    changedPaths: readonly string[],
  ): void {
    collector.add({
      code: 'Repo/CustomCodeChanged',
      severity: DiagnosticSeverity.fatal,
      message:
        `The integration changed custom code in ${changedPaths.join(', ')}; the local ` +
        `'${request.generatedBranch}' and '${request.integratedBranch}' branches are reset to ` +
        'their previous commits and nothing is pushed.',
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    });
  }
}
