import { DiagnosticSeverity, DomainException, type IDiagnostic } from '@stainlex/diagnostics';
import {
  GithubGitHost,
  ReviewRequestState,
  type IReviewRequestDraft,
  type IReviewRequestHost,
  type SpecBranchService,
} from '@stainlex/repo';

import { honouredActionInputs } from '../constants/action-inputs.constant.js';
import {
  apiUrlVariable,
  repositoryVariable,
  sharedModeInputs,
  specFetchTimeoutMs,
  specSyncBranch,
  specSyncTitle,
  syncModeInputs,
  tokenVariable,
} from '../constants/sync-mode.constant.js';
import { SyncSettingMissingException } from '../exceptions/sync-setting-missing.exception.js';
import { SyncSpecFetchFailedException } from '../exceptions/sync-spec-fetch-failed.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';

/** Decodes UTF-8 and throws on a byte sequence that is not, keeping a leading byte-order mark. */
const strictUtf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * The `sync` mode: spec polling for a scheduled workflow (F40 "Spec polling"; M6 task 592).
 *
 * @remarks
 * Fetches the spec URL. When the fetched text differs from what the sync branch holds (or from the
 * base branch, when there is no sync branch), it commits the spec onto `stainlex/spec-sync` and
 * opens one pull request into the base branch; a later change stacks a commit on that branch and
 * updates the same pull request, so there is never a second one. A run whose spec already
 * matches the branch makes no commit and never rewrites an open request. It opens one only when
 * the branch's tip, the pushed commit, was never proposed: no request in any state has a head commit
 * equal to it (a run that failed after its push, even when an earlier request was merged). A closed
 * or merged request at the tip means that exact spec was decided, so nothing is opened. A new spec
 * change moves the tip and opens a new request. A spec that reverts to the base's makes no commit;
 * an existing sync branch is left alone and `Action/SyncBranchStale` names it. The base branch is only read.
 * The push uses the checkout's own git credentials, UNCONFIRMED against a real runner.
 *
 * The branch is the `branch` input and the spec's path is `oas_path`: a stainlex mapping, since the
 * upload action has no sync input at all. `spec_url` is stainlex-only. An input that is set and
 * that this mode does not read raises `Action/InputNotUsed`, so none is silently ignored (P1).
 */
export class SyncModeService implements IActionModeRunner {
  /**
   * @param specBranchService - commits and pushes the spec onto the sync branch.
   * @param repositoryPath - the checkout the workflow runs in.
   */
  constructor(
    private readonly specBranchService: SpecBranchService,
    private readonly repositoryPath: string,
  ) {}

  /**
   * Runs the sync once.
   *
   * @param inputs - the action's inputs; `spec_url` and `oas_path` are required.
   * @param environment - the process environment, which names the repository and may hold a token.
   * @returns the Notes for inputs this mode does not read and, when the sync stopped on a typed
   *   failure (a missing setting, an unreadable spec, a git or forge failure), that failure, as
   *   build mode does. Anything else is a fault and is thrown.
   */
  async run(inputs: IActionInputs, environment: NodeJS.ProcessEnv): Promise<IActionModeOutcome> {
    const diagnostics = this.toUnusedInputNotes(inputs);
    try {
      diagnostics.push(...(await this.syncSpec(inputs, environment)));
      return { diagnostics, error: null };
    } catch (error) {
      if (error instanceof DomainException) {
        return { diagnostics, error };
      }
      throw error;
    }
  }

  /**
   * Fetches the spec, pushes it when it changed, and opens or updates the request.
   *
   * @returns the Notes the sync raised: one when the spec reverted to the base's while the sync
   *   branch still holds another.
   */
  private async syncSpec(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
  ): Promise<IDiagnostic[]> {
    const specUrl = this.requireValue(inputs.values.get('spec_url'), 'spec_url');
    const specPath = this.requireValue(inputs.values.get('oas_path'), 'oas_path');
    const repository = this.requireValue(environment[repositoryVariable], repositoryVariable);
    const baseBranch = inputs.values.get('branch') ?? this.resolveDefaultBranch();
    const specText = await this.fetchSpec(specUrl);
    const outcome = await this.specBranchService.pushSpec({
      repositoryPath: this.repositoryPath,
      baseBranch,
      syncBranch: specSyncBranch,
      specPath,
      specText,
      message: { text: inputs.values.get('commit_message') ?? specSyncTitle, trailers: [] },
    });
    if (outcome.isSyncBranchStale) {
      return [this.toStaleBranchNote(specUrl, specPath, baseBranch)];
    }
    if (!outcome.isChangePending || outcome.syncTip === null) {
      return [];
    }
    const draft: IReviewRequestDraft = {
      head: specSyncBranch,
      base: baseBranch,
      title: specSyncTitle,
      body: `The spec at ${specUrl} changed, so \`${specPath}\` is updated to match it.`,
    };
    await this.reconcileRequest(
      this.createHost(repository, inputs, environment),
      draft,
      outcome.syncTip,
      outcome.commit !== null,
    );
    return [];
  }

  /**
   * Opens or updates the request for a pending change, or leaves the forge alone.
   *
   * @param host - the forge.
   * @param draft - the request to open or write.
   * @param syncTip - the sync branch's tip, the commit a request must have been made at.
   * @param isPushed - whether this run pushed a commit.
   */
  private async reconcileRequest(
    host: IReviewRequestHost,
    draft: IReviewRequestDraft,
    syncTip: string,
    isPushed: boolean,
  ): Promise<void> {
    const requests = await host.listReviewRequests(draft.head);
    const open = requests.find((request) => request.state === ReviewRequestState.open);
    const isTipProposed = requests.some((request) => request.headCommit === syncTip);
    if (open !== undefined) {
      if (isPushed) {
        await host.updateReviewRequest(open.id, draft);
      }
    } else if (!isTipProposed) {
      await host.openReviewRequest(draft);
    }
  }

  private toStaleBranchNote(specUrl: string, specPath: string, baseBranch: string): IDiagnostic {
    return {
      code: 'Action/SyncBranchStale',
      severity: DiagnosticSeverity.note,
      message:
        `The spec at ${specUrl} matches \`${baseBranch}\` again, but \`${specSyncBranch}\` still ` +
        `holds a different \`${specPath}\`, so nothing was committed and the branch and its ` +
        'request were left as they are.',
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: `Close the request and delete \`${specSyncBranch}\` if the change is no longer wanted.`,
    };
  }

  private requireValue(value: string | undefined, setting: string): string {
    if (value === undefined || value === '') {
      throw new SyncSettingMissingException(setting);
    }
    return value;
  }

  private resolveDefaultBranch(): string {
    return honouredActionInputs.find((input) => input.name === 'branch')?.defaultValue ?? 'main';
  }

  private async fetchSpec(specUrl: string): Promise<string> {
    try {
      const response = await fetch(specUrl, { signal: AbortSignal.timeout(specFetchTimeoutMs) });
      if (!response.ok) {
        throw new Error(`the server answered ${String(response.status)}`);
      }
      return strictUtf8.decode(await response.arrayBuffer());
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'the request failed';
      throw new SyncSpecFetchFailedException(specUrl, reason);
    }
  }

  private createHost(
    repository: string,
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
  ): IReviewRequestHost {
    const [owner = '', name = ''] = repository.split('/');
    const apiBaseUrl = environment[apiUrlVariable];
    return new GithubGitHost({
      owner,
      repository: name,
      tokenInput: inputs.values.get('github_token'),
      environmentToken: environment[tokenVariable],
      ...(apiBaseUrl === undefined || apiBaseUrl === '' ? {} : { apiBaseUrl }),
    });
  }

  private toUnusedInputNotes(inputs: IActionInputs): IDiagnostic[] {
    return [...inputs.values.keys()]
      .filter((name) => ![...syncModeInputs, ...sharedModeInputs].includes(name))
      .map((name) => ({
        code: 'Action/InputNotUsed',
        severity: DiagnosticSeverity.note,
        message: `\`${name}\` is set but sync mode does not use it, so it had no effect.`,
        location: { spec: null, config: null, surface: null },
        target: null,
        fix: `Remove \`${name}\` from the sync workflow.`,
      }));
  }
}
