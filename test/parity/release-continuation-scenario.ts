import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ChangelogWriterService } from '../../packages/release/src/services/changelog-writer.service.js';
import { GithubGitHost } from '@stainlex/repo';
import { parseDocument } from 'yaml';

import { createReleaseModeParts } from '../../apps/action/src/action.module.js';
import { eventPathVariable } from '../../apps/action/src/constants/build-mode.constant.js';
import {
  apiUrlVariable,
  repositoryVariable,
} from '../../apps/action/src/constants/sync-mode.constant.js';
import type { IReleaseEvent } from '../../apps/action/src/interfaces/i-release-event.js';
import { ActionInputService } from '../../apps/action/src/services/action-input.service.js';
import { ReleaseModeService } from '../../apps/action/src/services/release-mode.service.js';
import { inputsOf } from '../../apps/action/src/services/sync-mode.spec-support.js';
import type { IScriptedGithubApi } from '../support/interfaces/i-scripted-github-api.js';
import type { IAdoptionRegenerationFixture } from './interfaces/i-adoption-regeneration-fixture.js';
import type { IReleaseContinuationStage } from './interfaces/i-release-continuation-stage.js';
import type { AdoptionRegenerationRepository } from './adoption-regeneration-repository.js';
import { repositoryRoot } from './parity-run-support.js';

/** The release branch the constructed layout adds at the release commit N0. */
export const releaseBranch = 'main';

/** The release PR's head branch (observed, F38). */
export const releaseHead = 'release-please--branches--main--changes--next';

/** The fixed changelog date (P3). */
const releaseDate = new Date('2026-12-05T00:00:00.000Z');

const pushToNext: IReleaseEvent = { ref: 'refs/heads/next' };

/**
 * Drives the action's `release` mode over an adopted repository on the scripted GitHub API and
 * records the release PR after each step (task 642, and lumaai's continuation from 1.18.2).
 */
export class ReleaseContinuationScenario {
  /** What each step left on the forge, by label, in the order the steps ran. */
  readonly stages = new Map<string, IReleaseContinuationStage>();

  private readonly service: ReleaseModeService;

  private eventCount = 0;

  /**
   * @param fixture - the adopted fixture.
   * @param scratchRoot - where the event files go.
   * @param api - the scripted GitHub API.
   * @param repository - the adopted repository, with its release branch.
   */
  constructor(
    private readonly fixture: IAdoptionRegenerationFixture,
    private readonly scratchRoot: string,
    private readonly api: IScriptedGithubApi,
    private readonly repository: AdoptionRegenerationRepository,
  ) {
    const parts = createReleaseModeParts(new ActionInputService(), repository.workingPath);
    this.service = new ReleaseModeService({
      ...parts,
      releasePullRequestParts: {
        ...parts.releasePullRequestParts,
        changelog: new ChangelogWriterService({ now: (): Date => releaseDate }),
      },
      createHost: (settings): GithubGitHost =>
        new GithubGitHost({ ...settings, uploadBaseUrl: api.origin }),
    });
  }

  /**
   * Reads a recorded stage.
   *
   * @param label - the stage.
   * @returns it.
   * @throws Error when no such stage ran.
   */
  read(label: string): IReleaseContinuationStage {
    const recorded = this.stages.get(label);
    if (recorded === undefined) {
      throw new Error(`no stage ${label}`);
    }
    return recorded;
  }

  /**
   * Runs a push to `next` and records the release PR.
   *
   * @param label - the stage's name.
   */
  async stage(label: string): Promise<void> {
    this.stages.set(label, { ...(await this.run(pushToNext)), ...this.readPullRequest(label) });
  }

  /**
   * Commits a change to `next` as the customer, then runs the release.
   *
   * @param message - the commit message.
   * @param label - the stage's name.
   */
  async change(message: string, label: string): Promise<void> {
    this.repository.commitToNext(message);
    await this.stage(label);
  }

  /**
   * Edits the open release PR's title as a person does, and runs the `edited` event.
   *
   * @param title - the new title.
   */
  async graduate(title: string): Promise<void> {
    const pull = this.openReleasePull();
    const before = pull.title;
    await fetch(
      `${this.api.origin}/repos/${this.fixture.productionRepo}/pulls/${String(pull.number)}`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title }),
      },
    );
    const outcome = await this.run(this.releaseEvent('edited', title, null, before));
    this.stages.set('graduated', { ...outcome, ...this.readPullRequest('graduated') });
  }

  /**
   * Merges the open release PR with a merge commit and runs the `closed` event, which tags it.
   *
   * @param tag - the tag the merge must carry, for a failure message.
   * @throws Error when the release run fails.
   */
  async merge(tag: string): Promise<void> {
    const pull = this.openReleasePull();
    const mergeCommit = this.repository.mergeReleasePull(releaseHead, releaseBranch);
    const outcome = await this.run(this.releaseEvent('closed', pull.title, mergeCommit));
    if (outcome.errorMessage !== null) {
      throw new Error(`merging ${tag} failed: ${outcome.errorMessage}`);
    }
  }

  /** @returns the tags on the mirror. */
  listTags(): string[] {
    return this.repository.gitMirror(['tag', '--list']).split('\n');
  }

  /** @returns the forge releases, in creation order. */
  listReleases(): ReturnType<IScriptedGithubApi['listReleases']> {
    const [owner = '', name = ''] = this.fixture.productionRepo.split('/');
    return this.api.listReleases(owner, name);
  }

  /**
   * Reads the manifest's root version at a branch on the mirror.
   *
   * @param branch - the branch.
   * @returns the version.
   */
  readManifestVersion(branch: string): string {
    const version: unknown = parseDocument(
      this.repository.gitMirror(['show', `${branch}:.release-please-manifest.json`]),
    ).get('.');
    return typeof version === 'string' ? version : '';
  }

  /**
   * Reads a file at a branch on the mirror.
   *
   * @param branch - the branch.
   * @param path - the path in the repository.
   * @returns the file's text.
   */
  readFile(branch: string, path: string): string {
    return this.repository.gitMirror(['show', `${branch}:${path}`]);
  }

  /**
   * Runs the release mode once for an event.
   *
   * @param event - the event that starts the run.
   * @returns the findings' codes and the failure's message.
   */
  private async run(
    event: IReleaseEvent,
  ): Promise<Pick<IReleaseContinuationStage, 'codes' | 'errorMessage'>> {
    this.eventCount += 1;
    const eventPath = join(this.scratchRoot, `event-${String(this.eventCount)}.json`);
    writeFileSync(eventPath, JSON.stringify(event));
    const outcome = await this.service.run(
      inputsOf({
        config_path: join(repositoryRoot, this.fixture.configPath),
        github_token: 'token',
      }),
      {
        [repositoryVariable]: this.fixture.productionRepo,
        [apiUrlVariable]: this.api.origin,
        [eventPathVariable]: eventPath,
      },
    );
    return {
      codes: outcome.diagnostics.map(({ code }) => code),
      errorMessage: outcome.error?.message ?? null,
    };
  }

  /**
   * Finds the open release pull request.
   *
   * @returns it.
   * @throws Error when none is open.
   */
  private openReleasePull(): ReturnType<AdoptionRegenerationRepository['listPulls']>[number] {
    const pull = this.repository
      .listPulls()
      .find(({ state, head }) => state === 'open' && head.ref === releaseHead);
    if (pull === undefined) {
      throw new Error('no open release pull request');
    }
    return pull;
  }

  /**
   * Builds the `pull_request` event of the release PR.
   *
   * @param action - the action.
   * @param title - the title now.
   * @param mergeCommit - the merge commit, or `null`.
   * @param previousTitle - the title before an edit.
   * @returns the event.
   */
  private releaseEvent(
    action: string,
    title: string,
    mergeCommit: string | null,
    previousTitle?: string,
  ): IReleaseEvent {
    const pull = this.repository.listPulls().find(({ head }) => head.ref === releaseHead);
    const repo = { full_name: this.fixture.productionRepo };
    return {
      action,
      ...(previousTitle === undefined ? {} : { changes: { title: { from: previousTitle } } }),
      pull_request: {
        number: pull?.number ?? 0,
        title,
        body: pull?.body ?? '',
        merged: mergeCommit !== null,
        merge_commit_sha: mergeCommit,
        head: { ref: releaseHead, sha: 'a'.repeat(40), repo },
        base: { ref: releaseBranch, sha: 'b'.repeat(40), repo },
      },
    };
  }

  /**
   * Reads the open release PR and its head branch's files from the mirror.
   *
   * @param label - the stage's name.
   * @returns what the stage records of the PR.
   */
  private readPullRequest(
    label: string,
  ): Omit<IReleaseContinuationStage, 'codes' | 'errorMessage'> {
    const open = this.repository
      .listPulls()
      .filter(({ state, head }) => state === 'open' && head.ref.startsWith('release-please--'));
    const hasHead = this.repository.readMirrorTip(releaseHead) !== null;
    const version = open[0]?.title.replace('release: ', '') ?? null;
    return {
      label,
      openPullTitles: open.map(({ title }) => title),
      version,
      headManifestVersion: hasHead ? this.readManifestVersion(releaseHead) : null,
      headStaleVersionPaths: hasHead ? this.listStaleVersionPaths(version ?? '') : null,
      releaseBranchManifestVersion: this.readManifestVersion(releaseBranch),
    };
  }

  /**
   * Lists the paths that carry the manifest's version in G0 whose text on the release PR's head
   * branch does not hold it.
   *
   * @param version - the version they must hold.
   * @returns those paths.
   */
  private listStaleVersionPaths(version: string): string[] {
    return this.repository.versionedPaths.filter(
      (path) => !this.readFile(releaseHead, path).includes(version),
    );
  }
}
