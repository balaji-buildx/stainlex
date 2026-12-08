import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';

import {
  configBranchCopyText,
  configBranchTrailerKey,
} from '../constants/config-branch.constant.js';
import { generatedBranch } from '../constants/generated-commit.constant.js';
import { mergeVetFailureReasons } from '../constants/merge-vet-failure-reason.constant.js';
import { ConfigBranchStep } from '../enums/config-branch-step.enum.js';
import { ConfigBranchConflictException } from '../exceptions/config-branch-conflict.exception.js';
import { MergeVetVerdict } from '../enums/merge-vet-verdict.enum.js';
import { ConfigBranchRefusedException } from '../exceptions/config-branch-refused.exception.js';
import type { ICommitTrailerValue } from '../interfaces/i-commit-trailer-value.js';
import type { IConfigBranchRequest } from '../interfaces/i-config-branch-request.js';
import type { IConfigBranchTips } from '../interfaces/i-config-branch-tips.js';
import type { IHunkFingerprint } from '../interfaces/i-hunk-fingerprint.js';
import type { IIntegrationChainParts } from '../interfaces/i-integration-chain-parts.js';
import type { IMergeVetFailure } from '../interfaces/i-merge-vet-failure.js';
import type { IMergeVetJudgement } from '../interfaces/i-merge-vet-judgement.js';
import type { IPickVetScope } from '../interfaces/i-pick-vet-scope.js';
import type { IQueuePickVetting } from '../interfaces/i-queue-pick-vetting.js';
import type { IIntegratedTreeCheck } from '../ports/integrated-tree-check.port.js';

/**
 * Copies a config branch's own custom code onto its parent when `<B>` is merged (F37 branch
 * table), for `ConfigBranchService`.
 *
 * @remarks
 * - In phase 2 a config branch merges into its parent once (ON-64). Any commit reachable from the
 *   parent, through every parent, with a `Stainlex-Config-Branch-Commit` line naming `<B>`
 *   anywhere in its message and in any case, or with an empty one, refuses the merge before
 *   anything moves (fail closed); incremental re-merge is phase 3.
 * - `ConfigBranchService` calls `assertNotMerged` before its other merge checks, and refuses a
 *   `<B>` holding a commit merged in from another branch since its fork (ON-63) before `copy`.
 * - The copy is `diff(integrated/<B>, <B>)`, made as one cherry-pick of a snapshot commit, never
 *   a git merge of `<B>`, which would bring `codegen/<B>`'s generated output with it. It records
 *   `<B> <B's tip>` in its trailer.
 * - The copy is then checked hunk by hunk with the invariant's counted comparison (P5): exactly
 *   `<B>`'s code arrived, or was on the parent already. Otherwise `Repo/CustomCodeChanged` (Fatal)
 *   is raised and the parent is set back, compare-and-swap, to the copy's own parent.
 * - Before the parent moves, the copy passes post-merge vetting with the verdict order of the
 *   integrated branch's picks (570-V and G2, the narrowed Python rule included): the tree it was
 *   made on is the parent's tip, and the generated tree is the generated commit the parent carries,
 *   the generated code the copied custom code now sits on. A copy that fails is refused as a
 *   conflict is, `configBranchConflict` naming the flagged files, and opens no review (ON-61).
 *
 * Stainlex-own, UNCONFIRMED against Stainless.
 */
export class ConfigBranchCopyService {
  /**
   * @param parts - git, the branches and the invariant's comparison.
   */
  constructor(private readonly parts: IIntegrationChainParts) {}

  /**
   * Copies `<B>`'s own custom code, `diff(integrated/<B>, <B>)`, onto the parent as one commit
   * carrying `Stainlex-Config-Branch-Commit: <B> <B's tip>`, then checks that exactly that code
   * arrived.
   *
   * @param request - the clone, the config branch and its parent.
   * @param tips - `<B>`'s tip, and `integrated/<B>`'s tip, which `<B>` contains.
   * @param treeCheck - the target's type check, which the copy passes before the parent moves.
   * @param collector - receives `Repo/CustomCodeChanged` and post-merge vetting's diagnostics.
   * @returns `false` when the copy changed anything else (the parent reset to its previous tip),
   *   else `true`, including when there was nothing to copy (no commit is made then).
   * @throws ConfigBranchConflictException when the copy conflicts or fails post-merge vetting; the
   *   parent has not moved.
   * @throws DomainException when the type check cannot run at all; the parent has not moved.
   * @throws GitCommandFailedException when git cannot run, or the parent is checked out or moved.
   */
  async copy(
    request: IConfigBranchRequest,
    tips: IConfigBranchTips,
    treeCheck: IIntegratedTreeCheck,
    collector: DiagnosticCollector,
  ): Promise<boolean> {
    const { repositoryPath, parentBranch } = request;
    const { git } = this.parts;
    const { configTip, integratedTip } = tips;
    const ownCode = await git.fingerprintHunks(repositoryPath, integratedTip, configTip, []);
    if (ownCode.length === 0) {
      return true;
    }
    const vetting = this.parts.mergeChain.vetting.createRun(
      { target: request.target, treeCheck },
      collector,
      false,
    );
    const copiedCommit = await this.copyOwnCode(request, tips, vetting);
    const parentBefore = await git.resolveRevision(repositoryPath, `${copiedCommit}^`);
    const [copied, onParent] = await Promise.all([
      git.fingerprintHunks(repositoryPath, parentBefore, copiedCommit, []),
      git.fingerprintHunks(repositoryPath, integratedTip, parentBefore, []),
    ]);
    const changedPaths = this.findCopyMismatches(ownCode, copied, onParent);
    if (changedPaths.length > 0) {
      collector.add({
        code: 'Repo/CustomCodeChanged',
        severity: DiagnosticSeverity.fatal,
        message:
          `Copying the custom code of '${request.configBranch}' onto '${parentBranch}' changed ` +
          `${changedPaths.join(', ')} beyond that code; the local '${parentBranch}' is reset to ` +
          'its previous commit and nothing is pushed.',
        location: { spec: null, config: null, surface: null },
        target: request.target,
        fix: null,
      });
      await git.resetBranches(repositoryPath, [
        { branch: parentBranch, expectedTip: copiedCommit, target: parentBefore },
      ]);
    }
    return changedPaths.length === 0;
  }

  /**
   * Refuses, before anything moves, a `<B>` merged into the parent before (ON-64): any commit the
   * parent reaches, through every parent, with a copy-record line (as `listTrailerValues` finds
   * them, continuation lines joined) whose first word is exactly `<B>`. Runs before every other
   * merge check, so an already-merged `<B>` hears the way on first.
   *
   * @remarks
   * A record with no value even after joining names no branch, so it cannot be attributed: it
   * blocks no branch, and `Repo/ConfigBranchRecordUnreadable` (Warning) names its commit.
   *
   * @param request - the clone, the config branch and its parent.
   * @param configTip - `<B>`'s tip.
   * @param collector - receives `Repo/ConfigBranchRecordUnreadable`.
   * @throws ConfigBranchRefusedException when such a record exists: untraceable when it names no
   *   commit stainlex can find, rewritten when `<B>` no longer contains the recorded commit, else
   *   already merged.
   */
  async assertNotMerged(
    request: IConfigBranchRequest,
    configTip: string,
    collector: DiagnosticCollector,
  ): Promise<void> {
    const { repositoryPath, configBranch, parentBranch } = request;
    const { branches } = this.parts;
    // The local parent only: a copy pushed from another clone shows once fetched, and the
    // fast-forward-only push stops a second copy reaching origin meanwhile.
    const records = await branches.listTrailerValues(
      repositoryPath,
      `refs/heads/${parentBranch}`,
      configBranchTrailerKey,
    );
    this.warnUnreadable(request, records, collector);
    const record = records.find(({ value }) => value.split(/\s+/)[0] === configBranch)?.value;
    if (record === undefined) {
      return;
    }
    const recorded = record.slice(configBranch.length).trim();
    const isTraceable =
      /^[0-9a-f]{40,64}$/.test(recorded) &&
      (await branches.findTip(repositoryPath, recorded)) !== null;
    if (!isTraceable) {
      throw ConfigBranchRefusedException.untraceable(request, record);
    }
    if (!(await branches.isAncestor(repositoryPath, recorded, configTip))) {
      throw ConfigBranchRefusedException.rewritten(request, recorded);
    }
    throw ConfigBranchRefusedException.alreadyMerged(request, recorded);
  }

  /**
   * Raises `Repo/ConfigBranchRecordUnreadable` (Warning) for each copy record with no value: it
   * names no branch, so it is ignored.
   *
   * @param request - the config branch, its parent and the build target.
   * @param records - the copy records the parent reaches.
   * @param collector - receives the warnings.
   */
  private warnUnreadable(
    request: IConfigBranchRequest,
    records: readonly ICommitTrailerValue[],
    collector: DiagnosticCollector,
  ): void {
    for (const { commit } of records.filter(({ value }) => value === '')) {
      collector.add({
        code: 'Repo/ConfigBranchRecordUnreadable',
        severity: DiagnosticSeverity.warning,
        message:
          `Commit ${commit} on '${request.parentBranch}' carries a '${configBranchTrailerKey}' ` +
          'record with no value, so it names no config branch and is ignored. If it recorded a ' +
          'copy of a config branch, do not merge that branch again.',
        location: { spec: null, config: null, surface: null },
        target: request.target,
        fix: null,
      });
    }
  }

  /**
   * Cherry-picks `diff(integrated/<B>, <B>)` onto the parent as one commit with git's 3-way merge,
   * through a one-parent snapshot of `<B>`'s tree on `integrated/<B>`'s tip, vetted before the
   * parent moves to it.
   *
   * @param request - the clone, the config branch and its parent.
   * @param tips - `<B>`'s tip, named by the copy's trailer, and `integrated/<B>`'s tip: the base.
   * @param vetting - the copy's post-merge vetting; its environment Note is raised once it ends.
   * @returns the copy, now the parent's tip.
   * @throws ConfigBranchConflictException when the pick conflicts or fails post-merge vetting; the
   *   parent has not moved.
   */
  private async copyOwnCode(
    request: IConfigBranchRequest,
    tips: IConfigBranchTips,
    vetting: IQueuePickVetting,
  ): Promise<string> {
    const { repositoryPath, configBranch, parentBranch } = request;
    const { configTip, integratedTip } = tips;
    const snapshot = await this.parts.branches.commitSnapshot(
      repositoryPath,
      configTip,
      integratedTip,
      {
        text: `${configBranchCopyText} '${configBranch}'`,
        trailers: [],
      },
    );
    const { mergeChain } = this.parts;
    const scope: IPickVetScope = {
      repositoryPath,
      integratedBranch: parentBranch,
      generatedCommit: await mergeChain.findQueueBase(
        repositoryPath,
        parentBranch,
        generatedBranch,
      ),
    };
    const outcome = await this.parts.git.cherryPick(repositoryPath, parentBranch, {
      commit: snapshot,
      trailer: { key: configBranchTrailerKey, value: `${configBranch} ${configTip}` },
      resolver: null,
      vetter: { vet: (picked) => this.vetCopy(request, vetting, scope, picked) },
    });
    mergeChain.vetting.reportLanded(vetting, vetting.log, parentBranch);
    if (outcome.commit === null) {
      throw new ConfigBranchConflictException(repositoryPath, {
        step: ConfigBranchStep.copy,
        configBranch,
        destination: parentBranch,
        conflictingCommit: configTip,
        conflictingPaths: outcome.conflictingPaths,
        landedCommits: [],
        isConfigBranchAdvanced: false,
        copyBase: integratedTip,
        isMergeVetFailure: outcome.isVetRefused,
      });
    }
    return outcome.commit;
  }

  /**
   * Vets the copy before the parent moves to it, with the judgement every pick onto the integrated
   * branch gets (570-V, G2).
   *
   * @param request - the config branch, its parent and the build target.
   * @param vetting - the copy's vetting.
   * @param scope - the clone, the parent, and the generated commit the parent carries.
   * @param picked - the committed copy, not yet on the parent; its first parent is the parent's tip.
   * @returns `null` when the copy lands (it passed, or it lands unvetted with a Warning); otherwise
   *   the flagged files, after `Repo/MergeVetFailed` was raised.
   * @throws DomainException when the check cannot run at all.
   */
  private async vetCopy(
    request: IConfigBranchRequest,
    vetting: IQueuePickVetting,
    scope: IPickVetScope,
    picked: string,
  ): Promise<readonly string[] | null> {
    const judgement = await this.parts.mergeChain.vetting.judge(
      vetting,
      scope,
      picked,
      `${picked}^`,
    );
    if (judgement.verdict === MergeVetVerdict.failed) {
      vetting.collector.add(this.describeCopyVetFailure(request, judgement));
      return judgement.merged.flaggedPaths;
    }
    if (judgement.verdict !== MergeVetVerdict.passed) {
      vetting.collector.add(this.describeUnvettedCopy(request, judgement));
    }
    return null;
  }

  /**
   * Builds `Repo/MergeVetFailed` for a copy that breaks the type check: it does not land, and the
   * fix points at `configBranchConflict`'s hand route for a copy, never at a review (ON-61).
   *
   * @param request - the config branch, its parent and the build target.
   * @param judgement - the `failed` judgement.
   * @returns the Warning.
   */
  private describeCopyVetFailure(
    request: IConfigBranchRequest,
    judgement: IMergeVetFailure,
  ): IDiagnostic {
    const { merged } = judgement;
    const { configBranch, parentBranch, target } = request;
    const files = merged.flaggedPaths.length === 0 ? '' : ` in ${merged.flaggedPaths.join(', ')}`;
    const summary =
      `Copying the custom code of '${configBranch}' onto '${parentBranch}' merges cleanly, but ` +
      `the merged code fails the ${target} type check (${merged.command})${files}` +
      `${mergeVetFailureReasons[judgement.failureReason]}; the copy does not land and ` +
      `'${parentBranch}' does not move (ON-61: a config branch opens no review).`;
    return {
      code: 'Repo/MergeVetFailed',
      severity: DiagnosticSeverity.warning,
      message: `${summary}\n${merged.outputExcerpt}`,
      location: { spec: null, config: null, surface: null },
      target,
      fix:
        "Follow the hand route the configBranchConflict error gives: apply the copy with 'git " +
        `apply --3way' on a branch made from '${parentBranch}', fix the flagged files there ` +
        `(custom code included), and fast-forward '${parentBranch}' to it.`,
    };
  }

  /**
   * Builds the Warning for a copy that landed unvetted: the parent already failed the check, or the
   * errors are confined to generated files that fail without custom code too.
   *
   * @param request - the config branch, its parent and the build target.
   * @param judgement - the `alreadyFailing` or `inconclusive` judgement.
   * @returns `Repo/MergeVetAlreadyFailing` or `Repo/MergeVetInconclusive`.
   */
  private describeUnvettedCopy(
    request: IConfigBranchRequest,
    judgement: IMergeVetJudgement,
  ): IDiagnostic {
    const { configBranch, parentBranch, target } = request;
    const check = `the ${target} type check (${judgement.merged.command})`;
    const isAlreadyFailing = judgement.verdict === MergeVetVerdict.alreadyFailing;
    return {
      code: isAlreadyFailing ? 'Repo/MergeVetAlreadyFailing' : 'Repo/MergeVetInconclusive',
      severity: DiagnosticSeverity.warning,
      message: isAlreadyFailing
        ? `'${parentBranch}' already fails ${check} before the copy of '${configBranch}', so ` +
          'the copy did not cause it and landed unvetted.'
        : `The copy of '${configBranch}' onto '${parentBranch}' fails ${check} only in ` +
          'generated files that fail without custom code too, so it cannot be vetted here and ' +
          'landed unvetted.',
      location: { spec: null, config: null, surface: null },
      target,
      fix: isAlreadyFailing
        ? `Fix the type errors on '${parentBranch}'.`
        : `Run ${check} on '${parentBranch}' with the SDK's dependencies installed.`,
    };
  }

  /**
   * Compares what arrived on the parent with `<B>`'s custom code, counting equal hunks with the
   * invariant's own comparison, so two identical hunks in one file are two hunks.
   *
   * @param ownCode - the hunks of `diff(integrated/<B>, <B>)`.
   * @param copied - the hunks of `diff(parent before, parent after)`.
   * @param onParent - the hunks of `diff(integrated/<B>, parent before)`: a hunk of `<B>`'s matched
   *   there, one for one, is already on the parent, so it does not arrive again.
   * @returns the paths where a hunk arrived that `<B>` does not hold, or one of `<B>`'s did not
   *   arrive and was not there already; sorted.
   */
  private findCopyMismatches(
    ownCode: readonly IHunkFingerprint[],
    copied: readonly IHunkFingerprint[],
    onParent: readonly IHunkFingerprint[],
  ): readonly string[] {
    const { invariant } = this.parts;
    const mismatches = [
      ...invariant.subtract(copied, ownCode),
      ...invariant.subtract(invariant.subtract(ownCode, copied), onParent),
    ];
    return [...new Set(mismatches.map((hunk) => hunk.path))].sort((left, right) =>
      left < right ? -1 : 1,
    );
  }
}
