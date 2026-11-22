import {
  DiagnosticCollector,
  DiagnosticSeverity,
  diagnosticCatalogue,
} from '@stainlex/diagnostics';
import {
  type ICustomCodeInvariantOutcome,
  generatedBranch,
  type IHunkFingerprint,
  releaseManagedPaths,
} from '@stainlex/repo';

import {
  customCodeChangedCode,
  customCodeChangedFix,
} from '../constants/adoption-invariant.constant.js';
import type { IAdoptionInvariant } from '../interfaces/i-adoption-invariant.js';
import type { IAdoptionInvariantParts } from '../interfaces/i-adoption-invariant-parts.js';
import type { IAdoptionInvariantRequest } from '../interfaces/i-adoption-invariant-request.js';

/**
 * Step 6 of `stainlex adopt` (repo adoption §4 step 6, M7 design §3.3 step 6): verifies the
 * adoption invariant two ways in the scratch clone, and raises `Adoption/CustomCodeChanged`
 * (Fatal) when either fails.
 *
 * @remarks
 * - **The integrated branch moved by exactly the drift.** The hunks of `diff(N0, N1)` must be the
 *   hunks of D = diff(G0, G1), compared as M6 compares hunks (`git patch-id --stable`, a counted
 *   match per path). D is read from the commits, never from the classified drift: T1 carries N0's
 *   manifest version, so G1's diff is wider than the classified paths (task 622, concern 8).
 *   - A D hunk missing from `diff(N0, N1)` is fine when M6 found the same hunk absorbed: N0 already
 *     made that change, so the pick was a no-op there (a version T1 took from N0, for example).
 *   - On a path resolved by a human or the AST merge, a D hunk missing from `diff(N0, N1)` is
 *     exempt, with one extra hunk per such missing D hunk (the resolution's own text): the
 *     "hunks resolved in the adoption conflict PR". Any other extra hunk there still fails.
 *     Counting the AST merge's paths as resolved widens §4's "adoption conflict PR" to them, as
 *     M6 does (UNCONFIRMED).
 * - **Custom code is unchanged.** M6's `CustomCodeInvariantService` compares C0 = diff(G0, N0)
 *   with C1 = diff(G1, N1). Its own `Repo/CustomCodeChanged` goes to a private collector and is
 *   dropped: adoption raises its own code, once, naming the paths of both checks.
 * - Both checks leave out the changelog, the manifest and the `extra-files` (repo adoption §4).
 *   The package manifest's version field is not left out: a version T1 took from N0 is absorbed.
 * - **On a failure** both local branches are set back to G0 and N0, compare-and-swapped, so
 *   nothing that failed can be pushed: by M6 when its check failed, else here. Deleting the scratch
 *   clone is then the whole rollback (M7 design appendix §C).
 * - **A conflict** leaves no N1 to verify: the check is deferred to the merged review. Its resume
 *   (task 631) must call {@link verify} with the reviewed N1 and the review's paths as
 *   `resolvedPaths`, not M6's check alone (a stainlex choice, UNCONFIRMED).
 */
export class AdoptionInvariantService {
  /**
   * @param parts - git, and M6's custom-code invariant.
   */
  constructor(private readonly parts: IAdoptionInvariantParts) {}

  /**
   * Verifies that adoption moved the integrated branch by exactly the drift and changed no custom
   * code.
   *
   * @param request - the scratch clone, its layout, step 5's commits, the `extra-files` and the
   *   collector.
   * @returns both checks' paths and the exempt and absorbed hunks; `null` when D did not apply
   *   and the adoption conflict review holds it, so there is no N1 yet.
   * @throws RevisionNotFoundException when a branch or one of the four commits is missing.
   * @throws GitCommandFailedException when git cannot run, or a branch to reset is checked out or
   *   moved meanwhile (then neither is reset).
   */
  async verify(request: IAdoptionInvariantRequest): Promise<IAdoptionInvariant | null> {
    const { integration } = request;
    const { adoptedIntegrated } = integration;
    if (adoptedIntegrated === null) {
      return null;
    }
    const [drift, moved] = await this.readMovedHunks(request, adoptedIntegrated);
    const customCode = await this.checkCustomCode(request);
    const [driftExempt, driftMismatched] = this.compareDrift(
      drift,
      moved,
      customCode.absorbedHunks,
      new Set(integration.resolvedPaths),
    );
    const driftMismatchPaths = this.sortPaths(driftMismatched);
    const isHeld = customCode.isHeld && driftMismatchPaths.length === 0;
    if (!isHeld) {
      this.raiseChanged(request, driftMismatchPaths, customCode.changedPaths);
      await this.restoreBaseBranches(request, adoptedIntegrated, customCode);
    }
    return {
      isHeld,
      driftMismatchPaths,
      customCodeChangedPaths: customCode.changedPaths,
      exemptHunks: [...driftExempt, ...customCode.exemptHunks],
      absorbedHunks: customCode.absorbedHunks,
    };
  }

  /**
   * Fingerprints D = diff(G0, G1) and `diff(N0, N1)`, leaving out the release-managed paths.
   *
   * @param request - the clone, the commits and the `extra-files`.
   * @param adoptedIntegrated - N1.
   * @returns the hunks of D, then the hunks of `diff(N0, N1)`.
   */
  private readMovedHunks(
    request: IAdoptionInvariantRequest,
    adoptedIntegrated: string,
  ): Promise<[readonly IHunkFingerprint[], readonly IHunkFingerprint[]]> {
    const { clonePath, integration } = request;
    const excluded = [...new Set([...releaseManagedPaths, ...request.releaseManagedPaths])];
    return Promise.all([
      this.parts.gitRepositoryService.fingerprintHunks(
        clonePath,
        integration.baseGenerated,
        integration.adoptedGenerated,
        excluded,
      ),
      this.parts.gitRepositoryService.fingerprintHunks(
        clonePath,
        integration.baseIntegrated,
        adoptedIntegrated,
        excluded,
      ),
    ]);
  }

  /**
   * Runs M6's custom-code invariant over C0 and C1, with its findings kept to itself.
   *
   * @param request - the clone, its layout, the commits and the `extra-files`.
   * @returns M6's outcome; when it did not hold, M6 has reset both local branches.
   */
  private checkCustomCode(
    request: IAdoptionInvariantRequest,
  ): Promise<ICustomCodeInvariantOutcome> {
    const { clonePath, layout, integration } = request;
    // M6's `Repo/CustomCodeChanged` speaks of a build's integration; adoption raises its own code.
    const privateCollector = new DiagnosticCollector(diagnosticCatalogue);
    return this.parts.customCodeInvariantService.check(
      {
        repositoryPath: clonePath,
        generatedBranch,
        integratedBranch: layout.integratedBranch,
        previousGenerated: integration.baseGenerated,
        previousIntegrated: integration.baseIntegrated,
        newGenerated: integration.adoptedGenerated,
        generatedResetTarget: integration.baseGenerated,
        releaseManagedPaths: request.releaseManagedPaths,
        resolvedPaths: integration.resolvedPaths,
        isClosingReview: false,
        isAcceptingCustomOnlyHunks: false,
      },
      privateCollector,
    );
  }

  /**
   * Finds the hunks that D and `diff(N0, N1)` do not share, and which of them a resolution
   * accounts for.
   *
   * @param drift - the hunks of D.
   * @param moved - the hunks of `diff(N0, N1)`.
   * @param absorbed - the custom hunks M6 found G1 makes itself, which N0 already had.
   * @param resolved - the paths a human or the AST merge resolved.
   * @returns the exempt hunks, then the mismatches. Exempt are, on a resolved path only: each D
   *   hunk missing from `diff(N0, N1)` (the resolution replaced it, so it overlaps a D hunk by
   *   being one), and one extra hunk of `diff(N0, N1)` per such missing D hunk on that path, the
   *   resolution's own text. Any further extra hunk on a resolved path is a mismatch, as is every
   *   unshared hunk elsewhere.
   * @remarks The pairing is by count per path, not by line range: the extra hunk's lines are N0's
   *   and the D hunk's are G0's, and on a resolved path custom code lies between the two.
   */
  private compareDrift(
    drift: readonly IHunkFingerprint[],
    moved: readonly IHunkFingerprint[],
    absorbed: readonly IHunkFingerprint[],
    resolved: ReadonlySet<string>,
  ): [readonly IHunkFingerprint[], readonly IHunkFingerprint[]] {
    const { customCodeInvariantService } = this.parts;
    const missing = customCodeInvariantService.subtract(
      customCodeInvariantService.subtract(drift, moved),
      absorbed,
    );
    const extra = customCodeInvariantService.subtract(moved, drift);
    const replaced = missing.filter((hunk) => resolved.has(hunk.path));
    const openReplacements = new Map<string, number>();
    for (const hunk of replaced) {
      openReplacements.set(hunk.path, (openReplacements.get(hunk.path) ?? 0) + 1);
    }
    const replacements = extra.filter((hunk) => {
      const open = openReplacements.get(hunk.path) ?? 0;
      openReplacements.set(hunk.path, open - 1);
      return open > 0;
    });
    const exempt = [...replaced, ...replacements];
    return [exempt, [...missing, ...extra].filter((hunk) => !exempt.includes(hunk))];
  }

  /**
   * Lists the paths of some hunks once each, sorted.
   *
   * @param hunks - the hunks.
   * @returns their paths.
   */
  private sortPaths(hunks: readonly IHunkFingerprint[]): readonly string[] {
    return [...new Set(hunks.map((hunk) => hunk.path))].sort((left, right) =>
      left < right ? -1 : 1,
    );
  }

  /**
   * Raises the one `Adoption/CustomCodeChanged` (Fatal), naming the paths of each failed check.
   *
   * @param request - the layout and the collector.
   * @param driftMismatchPaths - where `diff(N0, N1)` differs from D.
   * @param customCodeChangedPaths - where C1 differs from C0.
   */
  private raiseChanged(
    request: IAdoptionInvariantRequest,
    driftMismatchPaths: readonly string[],
    customCodeChangedPaths: readonly string[],
  ): void {
    const failures = [
      driftMismatchPaths.length === 0
        ? null
        : `the integrated branch did not move by exactly the drift in ${driftMismatchPaths.join(', ')}`,
      customCodeChangedPaths.length === 0
        ? null
        : `custom code changed in ${customCodeChangedPaths.join(', ')}`,
    ].filter((failure) => failure !== null);
    request.collector.add({
      code: customCodeChangedCode,
      severity: DiagnosticSeverity.fatal,
      message:
        `Adoption did not hold its invariant: ${failures.join('; ')}. The local ` +
        `'${generatedBranch}' and '${request.layout.integratedBranch}' branches are reset to ` +
        'G0 and N0, and nothing is pushed.',
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: customCodeChangedFix,
    });
  }

  /**
   * Sets both local branches back to G0 and N0 in one compare-and-swap transaction, unless M6's
   * failed check already did.
   *
   * @param request - the clone, its layout and G0, G1 and N0.
   * @param adoptedIntegrated - N1, where the integrated branch must still be.
   * @param customCode - M6's outcome: when it did not hold, M6 has reset both branches.
   */
  private async restoreBaseBranches(
    request: IAdoptionInvariantRequest,
    adoptedIntegrated: string,
    customCode: ICustomCodeInvariantOutcome,
  ): Promise<void> {
    if (!customCode.isHeld) {
      return;
    }
    const { integration } = request;
    await this.parts.gitRepositoryService.resetBranches(request.clonePath, [
      {
        branch: request.layout.integratedBranch,
        expectedTip: adoptedIntegrated,
        target: integration.baseIntegrated,
      },
      {
        branch: generatedBranch,
        expectedTip: integration.adoptedGenerated,
        target: integration.baseGenerated,
      },
    ]);
  }
}
