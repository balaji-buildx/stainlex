import { readFile } from 'node:fs/promises';

import type { IStainlexCore } from '@stainlex/core';
import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import { configHashTrailerKey, generatorTrailerKey, specHashTrailerKey } from '@stainlex/repo';

import { honouredActionInputs } from '../constants/action-inputs.constant.js';
import {
  buildModeInputs,
  eventPathVariable,
  githubTokenInput,
} from '../constants/build-mode.constant.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { IPushEvent } from '../interfaces/i-push-event.js';

/** The three trailers that mark a commit as stainlex's own output (M6 decision 4). */
const generatedCommitTrailerKeys = [generatorTrailerKey, specHashTrailerKey, configHashTrailerKey];

/**
 * The action's `build` mode (F40; M6 design §3.2.9): on a push, runs `stainlex build --integrate
 * --push`, so the build is committed onto `generated`, integrated and pushed.
 */
export class BuildModeService implements IActionModeRunner {
  /**
   * @param stainlexCore - the pipeline; only its `build` is used.
   * @param startDirectory - the checkout the run starts in; the config and spec are found from it.
   */
  constructor(
    private readonly stainlexCore: Pick<IStainlexCore, 'build'>,
    private readonly startDirectory: string,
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
    });
    return {
      diagnostics: [...this.toUnusedInputNotes(inputs), ...outcome.diagnostics],
      error: outcome.error,
    };
  }

  /**
   * One Note per set input that build mode does not use (P1: nothing is silently ignored).
   *
   * @remarks
   * `github_token` is not used: `--push` runs git, which uses the checkout's own credentials, and
   * the token is never written into git config. The Note says so.
   */
  private toUnusedInputNotes(inputs: IActionInputs): IDiagnostic[] {
    return honouredActionInputs
      .map((input) => input.name)
      .filter((name) => inputs.values.has(name) && !buildModeInputs.includes(name))
      .map((name) => ({
        code: 'Action/InputNotUsed',
        severity: DiagnosticSeverity.note,
        message:
          name === githubTokenInput
            ? `\`${name}\` is not used by build mode: the push uses the checkout's own git credentials.`
            : `\`${name}\` is set but build mode does not use it, so it had no effect.`,
        location: { spec: null, config: null, surface: null },
        target: null,
        fix: `Remove \`${name}\` from the workflow.`,
      }));
  }

  private resolveSpecOverrides(inputs: IActionInputs): readonly string[] {
    const specPath = inputs.values.get('oas_path');
    return specPath === undefined ? [] : [specPath];
  }

  /**
   * Reads the push's head commit message from the event file.
   *
   * @returns the message, or `null` when no event file is named or it has no head commit.
   */
  private async readHeadCommitMessage(environment: NodeJS.ProcessEnv): Promise<string | null> {
    const eventPath = environment[eventPathVariable] ?? '';
    if (eventPath === '') {
      return null;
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
