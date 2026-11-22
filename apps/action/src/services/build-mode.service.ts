import { readFile } from 'node:fs/promises';

import type { IStainlexCore } from '@stainlex/core';
import type { IDiagnostic } from '@stainlex/diagnostics';
import {
  configHashTrailerKey,
  GithubGitHost,
  GitlabReviewRequestHost,
  generatorTrailerKey,
  type IReviewRequestHost,
  specHashTrailerKey,
} from '@stainlex/repo';

import {
  buildModeInputs,
  eventPathVariable,
  gitlabBuildModeInputs,
  gitlabBuildUnusedInputReasons,
} from '../constants/build-mode.constant.js';
import {
  gitlabCommitMessageVariable,
  gitlabProjectPathVariable,
} from '../constants/gitlab-ci.constant.js';
import { repositoryVariable } from '../constants/sync-mode.constant.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { BuildSettingMissingException } from '../exceptions/build-setting-missing.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { IPushEvent } from '../interfaces/i-push-event.js';
import type { ActionInputService } from './action-input.service.js';

/** The three trailers that mark a commit as stainlex's own output (M6 decision 4). */
const generatedCommitTrailerKeys = [generatorTrailerKey, specHashTrailerKey, configHashTrailerKey];

/**
 * The action's `build` mode (F40; M6 design §3.2.9): on a push, runs `stainlex build --integrate
 * --push`, so the build is committed onto `generated`, integrated and pushed. A conflict opens its
 * review request on the forge the job runs in: GitHub, or GitLab under GitLab CI (task 586-F).
 */
export class BuildModeService implements IActionModeRunner {
  /**
   * @param stainlexCore - the pipeline; only its `build` is used.
   * @param startDirectory - the checkout the run starts in; the config and spec are found from it.
   * @param actionInputService - raises the Notes for set inputs the mode does not use.
   */
  constructor(
    private readonly stainlexCore: Pick<IStainlexCore, 'build'>,
    private readonly startDirectory: string,
    private readonly actionInputService: ActionInputService,
  ) {}

  /**
   * Builds, unless the push is the generator's own commit.
   *
   * @param inputs - the action's inputs; `config_path`, `oas_path` and `fail_on` are used.
   * @param environment - the process environment, which names the event file.
   * @returns the build's diagnostics, with one `Action/InputNotUsed` Note per set input the build
   *   does not use, and the build's own failure when it stopped on one. A run the loop guard skipped
   *   has neither.
   * @remarks
   * The loop guard: a push whose head commit message carries the `Stainlex-Generator`,
   * `Stainlex-Spec-Hash` and `Stainlex-Config-Hash` trailers is skipped, because the action's own
   * push of `generated` would otherwise start the action again. All three are needed, so a person's
   * commit that quotes one trailer still builds. A run with no event file, such as a manual
   * dispatch, always builds. Requiring all three is a stainlex choice, UNCONFIRMED against
   * Stainless's own guard.
   */
  async run(inputs: IActionInputs, environment: NodeJS.ProcessEnv): Promise<IActionModeOutcome> {
    const headCommitMessage = await this.readHeadCommitMessage(environment);
    if (headCommitMessage !== null && this.isGeneratedCommitMessage(headCommitMessage)) {
      return { diagnostics: [], error: null };
    }
    const reviewHost = this.resolveReviewHost(inputs, environment);
    const outcome = await this.stainlexCore.build({
      startDirectory: this.startDirectory,
      configOverride: inputs.values.get('config_path') ?? null,
      specOverrides: this.resolveSpecOverrides(inputs),
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: inputs.failOn,
      isTestStepSkipped: false,
      isIntegrating: true,
      isPushing: true,
      isResuming: false,
      ...(reviewHost === undefined ? {} : { reviewHost }),
    });
    return {
      diagnostics: [...this.toUnusedInputNotes(inputs, environment), ...outcome.diagnostics],
      error: outcome.error,
    };
  }

  /**
   * Picks the forge the conflict review opens its request on: GitLab under GitLab CI, else GitHub
   * where the workflow names its repository, else none, which leaves the review on local branches.
   *
   * @returns the forge's host, or `undefined` when no forge is configured.
   * @throws BuildSettingMissingException under GitLab CI when `CI_PROJECT_PATH` is unset.
   */
  private resolveReviewHost(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
  ): IReviewRequestHost | undefined {
    if (this.actionInputService.isGitlabCi(environment)) {
      const projectPath = environment[gitlabProjectPathVariable] ?? '';
      if (projectPath === '') {
        throw new BuildSettingMissingException(gitlabProjectPathVariable);
      }
      return new GitlabReviewRequestHost(
        this.actionInputService.toGitlabHostSettings(projectPath, environment),
      );
    }
    const repository = environment[repositoryVariable] ?? '';
    return repository === ''
      ? undefined
      : new GithubGitHost(
          this.actionInputService.toGithubHostSettings(repository, inputs, environment),
        );
  }

  private toUnusedInputNotes(inputs: IActionInputs, environment: NodeJS.ProcessEnv): IDiagnostic[] {
    const isGitlab = this.actionInputService.isGitlabCi(environment);
    return this.actionInputService.toUnusedInputNotes(
      inputs,
      ActionMode.build,
      isGitlab ? gitlabBuildModeInputs : buildModeInputs,
      isGitlab ? gitlabBuildUnusedInputReasons : undefined,
    );
  }

  private resolveSpecOverrides(inputs: IActionInputs): readonly string[] {
    const specPath = inputs.values.get('oas_path');
    return specPath === undefined ? [] : [specPath];
  }

  /**
   * Reads the push's head commit message from the event file, or from GitLab's
   * `CI_COMMIT_MESSAGE` where there is no event file.
   *
   * @returns the message, or `null` when neither is set or the event has no head commit.
   */
  private async readHeadCommitMessage(environment: NodeJS.ProcessEnv): Promise<string | null> {
    const eventPath = environment[eventPathVariable] ?? '';
    if (eventPath === '') {
      if (!this.actionInputService.isGitlabCi(environment)) {
        return null;
      }
      const commitMessage = environment[gitlabCommitMessageVariable] ?? '';
      return commitMessage === '' ? null : commitMessage;
    }
    const event = JSON.parse(await readFile(eventPath, 'utf8')) as IPushEvent;
    return event.head_commit?.message ?? null;
  }

  private isGeneratedCommitMessage(message: string): boolean {
    const lines = message.split(/\r?\n/);
    return generatedCommitTrailerKeys.every((key) =>
      lines.some((line) => line.startsWith(`${key}: `)),
    );
  }
}
