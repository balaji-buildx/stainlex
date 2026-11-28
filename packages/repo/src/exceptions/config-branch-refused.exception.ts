import { DomainException } from '@stainlex/diagnostics';

import {
  codegenBranchPrefix,
  configBranchTrailerKey,
  integratedBranchPrefix,
} from '../constants/config-branch.constant.js';
import type { IConfigBranchRequest } from '../interfaces/i-config-branch-request.js';

/**
 * The warning every hand route ends with: merging `<B>` itself brings its generated output.
 *
 * @param configBranch - the config branch.
 * @returns the sentence, without a full stop.
 */
function warnAgainstMerging(configBranch: string): string {
  return (
    `never merge '${configBranch}' itself, which brings '${codegenBranchPrefix}${configBranch}' ` +
    'output with it'
  );
}

/**
 * The way on after a config branch was merged once: a new config branch (ON-64).
 *
 * @param request - the config branch and its parent.
 * @returns the sentence, with its full stop.
 */
function startAgain(request: IConfigBranchRequest): string {
  const { configBranch, parentBranch } = request;
  return (
    `Start a new config branch from '${parentBranch}' for further work, under a name no copy ` +
    `record on '${parentBranch}' names, and ` +
    `${warnAgainstMerging(configBranch)}.`
  );
}

/**
 * Raised when a config branch cannot be built or merged as it stands (F37 branch table; ON-63): its
 * name is one stainlex reserves or git refuses, it has not been built yet, it lacks
 * `integrated/<B>`'s tip, a conflict review is open on the parent, its history holds a merge from
 * another branch, or it was merged into the parent before (ON-64: once per branch in phase 2).
 *
 * @remarks
 * Stainlex-own, UNCONFIRMED against Stainless. Nothing has moved when it is raised. Every hand route
 * it names diffs with `--binary`, never merges `<B>` itself, and records the copy with the
 * `Stainlex-Config-Branch-Commit` trailer, so no generated output reaches the parent and nothing is
 * copied twice. Exit `1`: a repository state the user can act on.
 */
export class ConfigBranchRefusedException extends DomainException {
  readonly code = 'configBranchRefused';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the SDK repository.
   * @param configBranch - the config branch.
   * @param reason - why, worded for the user and ending without a full stop.
   */
  constructor(
    readonly repositoryPath: string,
    readonly configBranch: string,
    reason: string,
  ) {
    super(`Config branch '${configBranch}' in ${repositoryPath} is refused: ${reason}.`, [
      repositoryPath,
    ]);
  }

  /**
   * A config branch build was asked to push or resume (569-W): F37 specifies no push for a config
   * branch, and a config branch opens no review to resume (ON-61). Stainlex-own, UNCONFIRMED.
   *
   * @param request - the clone and the config branch.
   * @returns the refusal.
   */
  static pushOrResume(request: IConfigBranchRequest): ConfigBranchRefusedException {
    return new ConfigBranchRefusedException(
      request.repositoryPath,
      request.configBranch,
      'a config branch build neither pushes nor resumes (F37 specifies no push for a config ' +
        'branch, and a config branch opens no review to resume, ON-61); build it without --push ' +
        'and --resume',
    );
  }

  /**
   * The config branch name is not one git accepts as a branch name (`git check-ref-format
   * --branch`).
   *
   * @param request - the clone and the config branch.
   * @returns the refusal.
   */
  static invalidName(request: IConfigBranchRequest): ConfigBranchRefusedException {
    return new ConfigBranchRefusedException(
      request.repositoryPath,
      request.configBranch,
      "git does not accept it as a branch name ('git check-ref-format --branch'); choose a " +
        'name git accepts',
    );
  }

  /**
   * `<B>` was merged into the parent before: a config branch merges once in phase 2 (ON-64).
   *
   * @param request - the clone, the config branch and its parent.
   * @param recorded - the `<B>` commit the earlier copy recorded.
   * @returns the refusal.
   */
  static alreadyMerged(
    request: IConfigBranchRequest,
    recorded: string,
  ): ConfigBranchRefusedException {
    const { configBranch, parentBranch } = request;
    return new ConfigBranchRefusedException(
      request.repositoryPath,
      configBranch,
      `it was merged into '${parentBranch}' before (a copy records ${recorded}), and in phase 2 a ` +
        `config branch merges once; merging it again could bring back code '${parentBranch}' has ` +
        `changed since. ${startAgain(request)}`,
    );
  }

  /**
   * An earlier copy of `<B>` recorded a commit `<B>` no longer contains (ON-63).
   *
   * @param request - the clone, the config branch and its parent.
   * @param recorded - the `<B>` commit the earlier copy recorded.
   * @returns the refusal.
   */
  static rewritten(request: IConfigBranchRequest, recorded: string): ConfigBranchRefusedException {
    const { configBranch, parentBranch } = request;
    return new ConfigBranchRefusedException(
      request.repositoryPath,
      configBranch,
      `it was merged into '${parentBranch}' before (a copy records ${recorded}), and it no longer ` +
        `contains that commit: it was rewritten, amended or rebased since. ${startAgain(request)}`,
    );
  }

  /**
   * `<B>` holds commits merged in from another branch since it forked (ON-63).
   *
   * @param request - the clone, the config branch and its parent.
   * @returns the refusal.
   */
  static notLinear(request: IConfigBranchRequest): ConfigBranchRefusedException {
    const { configBranch } = request;
    const integratedBranch = `${integratedBranchPrefix}${configBranch}`;
    return new ConfigBranchRefusedException(
      request.repositoryPath,
      configBranch,
      `it holds commits merged in from another branch ('${request.parentBranch}' or another ` +
        `config branch) since it forked from '${integratedBranch}', so its own custom code ` +
        `cannot be told apart. Only '${integratedBranch}' may be merged into it. Start a branch ` +
        `at '${integratedBranch}', cherry-pick only '${configBranch}''s own commits onto it, make ` +
        `that '${configBranch}', and merge again; ${warnAgainstMerging(configBranch)}`,
    );
  }

  /**
   * A copy record on the parent names `<B>` but no commit stainlex can follow (ON-63; ON-64 fails
   * closed, so a prose mention of the key naming `<B>` counts too).
   *
   * @param request - the clone, the config branch and its parent.
   * @param record - the record's value.
   * @returns the refusal.
   */
  static untraceable(request: IConfigBranchRequest, record: string): ConfigBranchRefusedException {
    const { configBranch, parentBranch } = request;
    return new ConfigBranchRefusedException(
      request.repositoryPath,
      configBranch,
      `the copy record '${configBranchTrailerKey}: ${record}' that '${parentBranch}' reaches ` +
        `names it but no commit stainlex can find, so it counts as merged before. ${startAgain(
          request,
        )}`,
    );
  }
}
