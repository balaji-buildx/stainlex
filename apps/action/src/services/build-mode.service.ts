import { readFile } from 'node:fs/promises';

import type { IStainlexCore } from '@stainlex/core';
import type { IDiagnostic } from '@stainlex/diagnostics';
import { configHashTrailerKey, generatorTrailerKey, specHashTrailerKey } from '@stainlex/repo';

import { eventPathVariable } from '../constants/build-mode.constant.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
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
   * @returns the build's diagnostics, or none when the loop guard skipped the run.
   * @throws DomainException the build stopped on (its own exit code).
   * @remarks
   * The loop guard: a push whose head commit message carries the `Stainlex-Generator`,
   * `Stainlex-Spec-Hash` and `Stainlex-Config-Hash` trailers is skipped, because the action's own
   * push of `generated` would otherwise start the action again. All three are needed, so a person's
   * commit that quotes one trailer still builds. A run with no event file, such as a manual
   * dispatch, always builds.
   */
  async run(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
  ): Promise<readonly IDiagnostic[]> {
    const headCommitMessage = await this.readHeadCommitMessage(environment);
    if (headCommitMessage !== null && this.isGeneratedCommitMessage(headCommitMessage)) {
      return [];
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
    if (outcome.error !== null) {
      throw outcome.error;
    }
    return outcome.diagnostics;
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
