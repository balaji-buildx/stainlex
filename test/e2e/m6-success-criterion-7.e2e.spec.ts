import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { IDiffJsonReport } from '../../packages/core/src/index.js';
import type { IReleaseEvent } from '../../apps/action/src/interfaces/i-release-event.js';
import { CommitMessageBlockService } from '../../apps/action/src/services/commit-message-block.service.js';
import { GithubFakeClient } from '../support/github-fake-client.mjs';
import { startFakeNpmRegistry } from '../support/fake-npm-registry.mts';
import type { IFakeNpmRegistry } from '../support/interfaces/i-registry-fakes.js';
import type { IScriptedGithubApi } from '../support/interfaces/i-scripted-github-api.js';
import { assertLoopbackBaseUrl, startScriptedGithubApi } from '../support/scripted-github-api.mjs';
import { spawnSync } from 'node:child_process';
import { renameModel } from '../support/spec-edits.mjs';
import { repositoryRoot, resolveSuiteScratchRoot, testTimeoutMs } from './e2e-support.js';
import { buildAcmeTypescript } from './m6-f38-release-breaks-support.js';
import { git } from './m6-f38-release-support.js';
import { runPublishScriptAgainstFake } from './m6-f39-publishing-support.js';
import { runMerge, runPreviewAndComment, runRelease } from './m6-success-criterion-7-modes.js';
import {
  copyReleaseConfig,
  createApiRepository,
  createSdkRemote,
  mergeSpecChange,
  releaseHead,
  releasedVersion,
  sdkRepositoryName,
  specPullNumber,
} from './m6-success-criterion-7-support.js';

/**
 * Success criterion 7 against the fakes, TypeScript (M6 task 597): a spec change reaches the registry
 * through the customer's CI. Each stage is the action's own mode, run in the checkout its workflow
 * runs it in, with the scripted GitHub API (task 567) as the forge and the fake npm registry (task
 * 583) as the registry. Nothing reaches the network and nothing is really published.
 *
 *   spec change on a branch -> `preview` (comment on the PR) -> merge -> `merge` (SDK `next`, from the
 *   comment's commit message) -> `release` on the push (release PR) -> merge the release PR ->
 *   `release` on the merged PR (tag and release) -> the generated `bin/publish-npm` against the fake.
 *
 * Not run: the workflows' YAML and the forge's own merge. The scripted API does not merge, so the PR
 * is marked merged and git merges the branches. The publish step runs the generated script in the
 * release package's scratch SDK (task 579), because the script needs `pnpm` and a built package;
 * the version it publishes is the one the release PR wrote into the SDK's `package.json`.
 *
 * UNCONFIRMED, and so not asserted: that GitHub, npm and the workflows behave as their fakes do.
 */
const scratchRoot = resolveSuiteScratchRoot('m6-success-criterion-7');
const blocks = new CommitMessageBlockService();
const cliPath = join(repositoryRoot, 'apps/cli/dist/main.js');

/** Whether the core builds the target: a diff of a renamed model lists it only when its writer is shipped. */
function isWriterShipped(target: string): boolean {
  const directory = join(scratchRoot, `probe-${target}`);
  mkdirSync(directory, { recursive: true });
  cpSync(join(repositoryRoot, 'test/fixtures/acme/m0'), directory, { recursive: true });
  const configPath = join(directory, 'stainless.yml');
  writeFileSync(
    configPath,
    `${readFileSync(configPath, 'utf8')}  ${target}: { package_name: acme }
`,
  );
  git(directory, ['init', '--quiet', '--initial-branch=main']);
  git(directory, ['add', '--all']);
  git(directory, ['commit', '--quiet', '-m', 'baseline']);
  writeFileSync(configPath, renameModel(readFileSync(configPath, 'utf8')));
  const probe = spawnSync(process.execPath, [cliPath, 'diff', 'main', '--format', 'json'], {
    cwd: directory,
    encoding: 'utf8',
  });
  const report = JSON.parse(probe.stdout) as IDiffJsonReport;
  return report.targets.some((entry) => entry.target === target);
}

describe('success criterion 7 against the fakes (M6 task 597)', () => {
  const fake = new GithubFakeClient();
  let api: IScriptedGithubApi;
  let npm: IFakeNpmRegistry;

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
    npm = await startFakeNpmRegistry();
  });

  afterAll(async () => {
    await npm.stop();
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  beforeEach(async () => {
    api = await startScriptedGithubApi();
    fake.api = api;
    assertLoopbackBaseUrl(api.origin);
  });

  afterEach(async () => {
    await fake.stop();
  });

  it(
    'typescript: a spec change reaches the npm fake as a release',
    async () => {
      const root = join(scratchRoot, 'typescript');
      mkdirSync(root, { recursive: true });
      const baseSdk = await buildAcmeTypescript(join(root, 'base-build'), (text) => text);
      const sdkRemotePath = createSdkRemote(root, baseSdk);
      const apiPath = createApiRepository(root);
      const configPath = copyReleaseConfig(root, apiPath);
      api.trackBranchTips((branch) => git(sdkRemotePath, ['rev-parse', `refs/heads/${branch}`]));

      // 1. Preview: the comment carries the commit message the merge will use.
      const preview = await runPreviewAndComment(api, apiPath, join(root, 'preview'));
      expect(preview.outcome.error).toBeNull();
      const [comment] = api.listComments('o', 'r', specPullNumber);
      const message =
        blocks.readBlocks(comment?.body ?? '').find(({ target }) => target === 'typescript')
          ?.message ?? '';
      expect(message).toMatch(/^feat\(api\): /u);

      // 2. Merge: the SDK's `generated` and `next` get that message.
      const mergeCommit = mergeSpecChange({ apiPath, sdkRemotePath, configPath });
      const merged = await runMerge(root, apiPath, mergeCommit, api);
      expect(merged.error).toBeNull();
      for (const branch of ['generated', 'next']) {
        expect(git(sdkRemotePath, ['log', '-1', '--format=%s', branch])).toBe(
          message.split('\n')[0],
        );
      }

      // 3. Release, on the push to `next`: the release PR.
      const sdkCheckout = join(root, 'sdk-checkout');
      git(root, ['clone', '--quiet', sdkRemotePath, sdkCheckout]);
      const base = { sdkCheckout, configPath, repository: sdkRepositoryName };
      const pushed = await runRelease(
        root,
        { ...base, name: 'push-event', event: { ref: 'refs/heads/next' } },
        api,
      );
      expect(pushed.error).toBeNull();
      const [pull] = api.listPulls('acme', 'acme-sdk');
      expect(api.listPulls('acme', 'acme-sdk')).toHaveLength(1);
      expect(pull?.title).toBe('release: 1.3.0');
      expect(pull?.body).toContain(message.split('\n')[0]?.replace(/^feat\(api\): /u, '') ?? '');

      // 4. Merge the release PR, then release on the merged event.
      git(sdkCheckout, ['fetch', '--quiet', 'origin']);
      git(sdkCheckout, ['checkout', '--quiet', 'main']);
      git(sdkCheckout, [
        'merge',
        '--quiet',
        '--no-ff',
        '-m',
        'Merge release',
        `origin/${releaseHead}`,
      ]);
      git(sdkCheckout, ['push', '--quiet', 'origin', 'main']);
      const releaseCommit = git(sdkCheckout, ['rev-parse', 'HEAD']);
      api.mergePull('acme', 'acme-sdk', pull?.number ?? 1, releaseCommit);
      const closed: IReleaseEvent = {
        action: 'closed',
        pull_request: {
          number: pull?.number ?? 1,
          title: pull?.title ?? '',
          body: pull?.body ?? null,
          merged: true,
          merge_commit_sha: releaseCommit,
          head: {
            ref: releaseHead,
            sha: git(sdkRemotePath, ['rev-parse', `refs/heads/${releaseHead}`]),
            repo: { full_name: sdkRepositoryName },
          },
          base: { ref: 'main', sha: releaseCommit, repo: { full_name: sdkRepositoryName } },
        },
      };
      const released = await runRelease(
        root,
        { ...base, name: 'closed-event', event: closed },
        api,
      );
      expect(released.error).toBeNull();
      expect(git(sdkRemotePath, ['rev-parse', 'v1.3.0^{commit}'])).toBe(releaseCommit);
      expect(api.listReleases('acme', 'acme-sdk').map(({ tag_name: tag }) => tag)).toEqual([
        'v1.3.0',
      ]);

      // 5. Publish: the SDK as released says its version, and the fake registry receives it.
      const packageJson = JSON.parse(
        git(sdkRemotePath, ['show', `${releaseCommit}:package.json`]),
      ) as {
        version: string;
      };
      expect(packageJson.version).toBe('1.3.0');
      expect(packageJson.version).not.toBe(releasedVersion);
      const script = git(sdkRemotePath, ['show', `${releaseCommit}:bin/publish-npm`]);
      const publish = await runPublishScriptAgainstFake(script, packageJson.version, npm);
      expect(publish.exitCode, publish.output).toBe(0);
      expect(npm.readPackument('@acme/sdk')?.['dist-tags']).toEqual({ latest: '1.3.0' });
    },
    testTimeoutMs * 2,
  );

  for (const target of ['python', 'go']) {
    it.skipIf(!isWriterShipped(target))(
      `${target}: a spec change reaches the registry fake [skipped until M5 registers the ${target} writer]`,
      () => {
        // Fails loudly the day the writer ships, so the case is wired to its registry fake then.
        throw new Error(
          `the ${target} writer is shipped: wire its SDK repository and registry fake here`,
        );
      },
    );
  }
});
