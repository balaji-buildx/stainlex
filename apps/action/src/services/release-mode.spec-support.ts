import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IReleaseBreakScope } from '@stainlex/core';
import type { IBreakingChangeAcknowledgement } from '@stainlex/release';
import { GithubGitHost } from '@stainlex/repo';

import { GithubFakeClient } from '../../../../test/support/github-fake-client.mjs';
import type { IScriptedGithubApi } from '../../../../test/support/interfaces/i-scripted-github-api.js';
import {
  assertLoopbackBaseUrl,
  startScriptedGithubApi,
} from '../../../../test/support/scripted-github-api.mjs';
import { createReleaseModeParts } from '../action.module.js';
import { eventPathVariable } from '../constants/build-mode.constant.js';
import { apiUrlVariable, repositoryVariable } from '../constants/sync-mode.constant.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IReleaseEvent } from '../interfaces/i-release-event.js';
import { ActionInputService } from './action-input.service.js';
import { ReleaseModeService } from './release-mode.service.js';
import { git, inputsOf } from './sync-mode.spec-support.js';

/** The release PR's head branch for base `main` (release workflow observed, §3). */
export const releaseHead = 'release-please--branches--main--changes--next';

/** The TypeScript SDK's entry at `1.2.3`: one exported function, which a later commit may drop. */
export const typescriptEntryAtRelease =
  'export function create(name: string): string {\n  return name;\n}\n';

/** A release-please config with the observed fields and three changelog sections. */
export const releaseConfigText = `${JSON.stringify(
  {
    packages: { '.': {} },
    $schema: 'https://example.invalid/schema.json',
    'include-v-in-tag': true,
    'include-component-in-tag': false,
    versioning: 'prerelease',
    prerelease: true,
    'bump-minor-pre-major': true,
    'bump-patch-for-minor-pre-major': false,
    'pull-request-header': 'Automated Release PR',
    'pull-request-title-pattern': `release: \${version}`,
    'changelog-sections': [
      { type: 'feat', section: 'Features' },
      { type: 'fix', section: 'Bug Fixes' },
      { type: 'test', section: 'Tests', hidden: true },
    ],
    'release-type': 'go',
    'extra-files': ['internal/version.go'],
  },
  null,
  2,
)}\n`;

/**
 * An SDK repository at `1.2.3` on a bare remote, with one `feat` commit on `next`; the
 * `stainless.yml` that names it; a scripted GitHub API whose pull requests follow the branches; and
 * the release mode under test.
 *
 * @remarks
 * `start()` in `beforeEach`, `stop()` in `afterEach`.
 */
export class ReleaseModeFixture {
  root = '';
  remote = '';
  seed = '';
  workspace = '';
  configPath = '';
  environment: NodeJS.ProcessEnv = {};
  /** The `release-type` of the config on `main`; set before `start()` to change it. */
  releaseType = 'go';
  /** The service under test; set by `start()`. */
  service!: ReleaseModeService;
  /** The scripted GitHub API; set by `start()`. */
  api!: IScriptedGithubApi;
  readonly fake = new GithubFakeClient();
  /** What the stub break finder was asked, in call order. */
  readonly breakScopes: IReleaseBreakScope[] = [];
  /** What the stub break finder answers; none unless a test sets them. */
  breaks: IBreakingChangeAcknowledgement[] | null = [];
  private eventCount = 0;

  /** Creates the remote, the clone, the config, the API and the service. */
  async start(): Promise<void> {
    this.root = mkdtempSync(join(tmpdir(), 'stainlex-release-mode-'));
    this.createRepositories();
    this.configPath = join(this.root, 'stainless.yml');
    this.writeConfig('');
    this.api = await startScriptedGithubApi();
    this.api.trackBranchTips((branch) => this.readRemoteTip(branch));
    this.fake.api = this.api;
    assertLoopbackBaseUrl(this.api.origin);
    this.environment = { [repositoryVariable]: 'o/r', [apiUrlVariable]: this.api.origin };
    const parts = createReleaseModeParts(new ActionInputService(), this.workspace);
    this.breakScopes.length = 0;
    this.breaks = [];
    this.service = new ReleaseModeService({
      ...parts,
      releaseBreakFinder: {
        findBreaks: (scope): Promise<readonly IBreakingChangeAcknowledgement[] | null> => {
          this.breakScopes.push(scope);
          return Promise.resolve(this.breaks);
        },
      },
      createHost: (settings): GithubGitHost =>
        new GithubGitHost({ ...settings, uploadBaseUrl: this.api.origin }),
    });
  }

  /**
   * Rebuilds the service with the real break finder, task 578's detection over the surface readers,
   * instead of the stub, and names the repository by the TypeScript target in `stainless.yml`.
   */
  useDetectedBreaks(): void {
    writeFileSync(
      this.configPath,
      'organization:\n  name: acme\ntargets:\n  typescript:\n    package_name: acme\n    production_repo: o/r\n',
    );
    this.service = new ReleaseModeService({
      ...createReleaseModeParts(new ActionInputService(), this.workspace),
      createHost: (settings): GithubGitHost =>
        new GithubGitHost({ ...settings, uploadBaseUrl: this.api.origin }),
    });
  }

  /** Stops the API and removes the scratch directory. */
  async stop(): Promise<void> {
    await this.fake.stop();
    rmSync(this.root, { recursive: true, force: true });
  }

  /** Writes `stainless.yml` naming the repository, with `publish` lines under the Go target. */
  writeConfig(publishLines: string): void {
    writeFileSync(
      this.configPath,
      `organization:\n  name: acme\ncodeflow:\n  reviewers: [alice]\ntargets:\n  go:\n    production_repo: o/r\n${publishLines}`,
    );
  }

  /** The inputs a release workflow gives, plus any `extra` ones. */
  releaseInputs(extra: Record<string, string> = {}): IActionInputs {
    return inputsOf({ config_path: this.configPath, github_token: 'token', ...extra });
  }

  /** The environment of a run started by `event`. */
  withEvent(event: IReleaseEvent): NodeJS.ProcessEnv {
    this.eventCount += 1;
    const path = join(this.root, `event-${String(this.eventCount)}.json`);
    writeFileSync(path, JSON.stringify(event));
    return { ...this.environment, [eventPathVariable]: path };
  }

  /** Where the remote has a branch. */
  readRemoteTip(branch: string): string {
    return git(this.remote, ['rev-parse', `refs/heads/${branch}`]);
  }

  /** A file on a remote branch. */
  readRemote(branch: string, path: string): string {
    return git(this.remote, ['show', `refs/heads/${branch}:${path}`]);
  }

  /** The requests since `from` that write. */
  listWritesSince(from: number): readonly string[] {
    return this.api
      .listRecordedRequests()
      .slice(from)
      .filter((request) => request.method !== 'GET')
      .map((request) => `${request.method} ${request.path}`);
  }

  /** Lands a commit on the remote's `next`. */
  pushToNext(path: string, content: string, message: string): void {
    git(this.seed, ['checkout', '--quiet', 'next']);
    writeFileSync(join(this.seed, path), content);
    git(this.seed, ['add', '--all']);
    git(this.seed, ['commit', '--quiet', '-m', message]);
    git(this.seed, ['push', '--quiet', this.remote, 'next']);
  }

  /**
   * Merges the release PR's head branch into the remote's `main` with a merge commit, as GitHub's
   * merge button would.
   *
   * @returns the merge commit.
   */
  mergeReleasePullRequest(): string {
    git(this.seed, ['fetch', '--quiet', this.remote, `${releaseHead}:refs/remotes/r/head`]);
    git(this.seed, ['checkout', '--quiet', 'main']);
    git(this.seed, ['merge', '--quiet', '--no-ff', '-m', 'Merge release', 'refs/remotes/r/head']);
    git(this.seed, ['push', '--quiet', this.remote, 'main']);
    return git(this.seed, ['rev-parse', 'HEAD']);
  }

  /**
   * Squash-merges the release PR's head branch into the remote's `main`, as GitHub's squash button
   * would: one new commit whose parent is `main`'s tip, so `next` never contains it.
   *
   * @returns the squash commit.
   */
  squashReleasePullRequest(): string {
    git(this.seed, ['fetch', '--quiet', this.remote, `${releaseHead}:refs/remotes/r/head`]);
    git(this.seed, ['checkout', '--quiet', 'main']);
    git(this.seed, ['merge', '--quiet', '--squash', 'refs/remotes/r/head']);
    git(this.seed, ['commit', '--quiet', '-m', 'release: 1.3.0 (#1)']);
    git(this.seed, ['push', '--quiet', this.remote, 'main']);
    return git(this.seed, ['rev-parse', 'HEAD']);
  }

  /**
   * Deletes the release PR's head branch on the remote, as GitHub's auto-delete does after a merge,
   * and the workspace's remote-tracking copy, so the next run sees no head branch.
   */
  deleteReleaseHead(): void {
    git(this.remote, ['update-ref', '-d', `refs/heads/${releaseHead}`]);
    git(this.workspace, ['update-ref', '-d', `refs/remotes/origin/${releaseHead}`]);
  }

  /**
   * Tells how the release PR would merge now: whether the head branch contains the remote's `main`
   * and whether `git merge-tree` merges it with no conflict (the helper fails on one), to the head's
   * own tree.
   *
   * @returns whether the merge is clean and lands exactly the head branch's tree.
   */
  isReleasePullRequestMergeable(): boolean {
    git(this.remote, ['merge-base', '--is-ancestor', 'main', releaseHead]);
    const merged = git(this.remote, ['merge-tree', '--write-tree', 'main', releaseHead]);
    return merged === git(this.remote, ['rev-parse', `${releaseHead}^{tree}`]);
  }

  private createRepositories(): void {
    this.remote = join(this.root, 'remote.git');
    git(this.root, ['init', '--quiet', '--bare', '--initial-branch=main', this.remote]);
    this.seed = join(this.root, 'seed');
    this.writeReleaseFiles();
    git(this.seed, ['add', '--all']);
    git(this.seed, ['commit', '--quiet', '-m', 'release: 1.2.3']);
    git(this.seed, ['tag', 'v1.2.3']);
    git(this.seed, ['push', '--quiet', this.remote, 'main', 'v1.2.3']);
    git(this.seed, ['checkout', '--quiet', '-b', 'next']);
    this.pushToNext('widgets.go', 'package sdk\n', 'feat: add widgets');
    git(this.root, ['clone', '--quiet', this.remote, 'workspace']);
    this.workspace = join(this.root, 'workspace');
  }

  /** Writes the SDK at `1.2.3` into a new seed repository on `main`. */
  private writeReleaseFiles(): void {
    mkdirSync(join(this.seed, 'internal'), { recursive: true });
    git(this.seed, ['init', '--quiet', '--initial-branch=main']);
    writeFileSync(
      join(this.seed, 'release-please-config.json'),
      releaseConfigText.replace('"release-type": "go"', `"release-type": "${this.releaseType}"`),
    );
    writeFileSync(join(this.seed, '.release-please-manifest.json'), '{\n  ".": "1.2.3"\n}\n');
    writeFileSync(
      join(this.seed, 'CHANGELOG.md'),
      '# Changelog\n\n## 1.2.3 (2026-11-01)\n\n* old\n',
    );
    writeFileSync(
      join(this.seed, 'internal', 'version.go'),
      'package internal\n\nconst PackageVersion = "1.2.3" // x-release-please-version\n',
    );
    writeFileSync(join(this.seed, 'dist.txt'), 'asset bytes\n');
    mkdirSync(join(this.seed, 'src'), { recursive: true });
    writeFileSync(join(this.seed, 'src', 'index.ts'), typescriptEntryAtRelease);
  }
}
