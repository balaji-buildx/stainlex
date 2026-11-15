import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { repositoryVariable } from '../constants/github-environment.constant.js';
import { specSyncBranch } from '../constants/sync-mode.constant.js';
import { SyncSettingMissingException } from '../exceptions/sync-setting-missing.exception.js';
import { SyncSpecFetchFailedException } from '../exceptions/sync-spec-fetch-failed.exception.js';
import { git, specPath, SyncModeFixture } from './sync-mode.spec-support.js';

describe('the action sync mode', () => {
  const fixture = new SyncModeFixture();

  beforeEach(async () => {
    await fixture.start();
  });

  afterEach(async () => {
    await fixture.stop();
  });

  it('opens one pull request when the spec changed', async () => {
    fixture.specBody = 'v1\n';

    const outcome = await fixture.service.run(fixture.syncInputs(), fixture.environment);

    expect(outcome).toEqual({ diagnostics: [], error: null });
    const pulls = fixture.api.listPulls('o', 'r');
    expect(pulls).toHaveLength(1);
    expect(pulls[0]).toMatchObject({ head: { ref: specSyncBranch }, base: { ref: 'main' } });
    expect(fixture.readRemoteSpec()).toBe('v1');
    expect(git(fixture.remote, ['show', `refs/heads/main:${specPath}`])).toBe('v0');
  });

  it('opens nothing when the spec is unchanged', async () => {
    await fixture.service.run(fixture.syncInputs(), fixture.environment);

    expect(fixture.api.listPulls('o', 'r')).toHaveLength(0);
    expect(git(fixture.remote, ['branch', '--list', specSyncBranch])).toBe('');
  });

  it('updates the same pull request on a second change, and does nothing on a repeat', async () => {
    fixture.specBody = 'v1\n';
    await fixture.service.run(fixture.syncInputs(), fixture.environment);
    const firstTip = fixture.readRemoteTip(specSyncBranch);

    await fixture.service.run(fixture.syncInputs(), fixture.environment);
    expect(fixture.readRemoteTip(specSyncBranch)).toBe(firstTip);

    fixture.specBody = 'v2\n';
    await fixture.service.run(fixture.syncInputs(), fixture.environment);

    expect(fixture.api.listPulls('o', 'r')).toHaveLength(1);
    expect(fixture.readRemoteSpec()).toBe('v2');
    expect(git(fixture.remote, ['rev-parse', `${specSyncBranch}^`])).toBe(firstTip);
  });

  it('does not touch an open pull request when the spec is unchanged', async () => {
    fixture.specBody = 'v1\n';
    await fixture.service.run(fixture.syncInputs(), fixture.environment);
    const recordedBefore = fixture.api.listRecordedRequests().length;

    await fixture.service.run(fixture.syncInputs(), fixture.environment);

    const writes = fixture.api
      .listRecordedRequests()
      .slice(recordedBefore)
      .filter((request) => request.method !== 'GET');
    expect(writes).toEqual([]);
    expect(fixture.api.listPulls('o', 'r')).toHaveLength(1);
  });

  it('opens nothing when only the base moved and the spec is unchanged', async () => {
    fixture.moveMainOnOtherFiles();

    const outcome = await fixture.service.run(fixture.syncInputs(), fixture.environment);

    expect(outcome.error).toBeNull();
    expect(fixture.api.listPulls('o', 'r')).toHaveLength(0);
    expect(git(fixture.remote, ['branch', '--list', specSyncBranch])).toBe('');
  });

  it('fails, with no push, when the spec is not UTF-8 text', async () => {
    fixture.specBody = Buffer.from([0xff, 0xfe, 0x00]);

    const { error } = await fixture.service.run(fixture.syncInputs(), fixture.environment);

    expect(error).toBeInstanceOf(SyncSpecFetchFailedException);
    expect(git(fixture.remote, ['branch', '--list', specSyncBranch])).toBe('');
  });

  it('names each set input it does not read in a Note, and none it does', async () => {
    const { diagnostics } = await fixture.service.run(
      fixture.syncInputs({
        make_comment: 'true',
        output_dir: 'out',
        fail_on: 'error',
        commit_message: 'x',
      }),
      fixture.environment,
    );

    expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      'Action/InputNotUsed',
      'Action/InputNotUsed',
    ]);
    expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
      '`make_comment` is set but sync mode does not use it, so it had no effect.',
      '`output_dir` is set but sync mode does not use it, so it had no effect.',
    ]);
  });

  it('uses commit_message as the commit message', async () => {
    fixture.specBody = 'v1\n';

    await fixture.service.run(
      fixture.syncInputs({ commit_message: 'fix: new spec' }),
      fixture.environment,
    );

    expect(git(fixture.remote, ['log', '-1', '--format=%s', `refs/heads/${specSyncBranch}`])).toBe(
      'fix: new spec',
    );
  });

  it.each([
    ['spec_url', { spec_url: '' }],
    ['oas_path', { oas_path: '' }],
  ])('refuses to run without %s', async (name, override) => {
    const { error } = await fixture.service.run(fixture.syncInputs(override), fixture.environment);

    expect(error).toBeInstanceOf(SyncSettingMissingException);
    expect(error).toMatchObject({ setting: name });
  });

  it('refuses to run outside a repository workflow', async () => {
    const { error } = await fixture.service.run(fixture.syncInputs(), {});

    expect(error).toMatchObject({ setting: repositoryVariable });
  });

  it('fails when the server does not answer with a success status', async () => {
    fixture.specStatus = 503;

    const { error } = await fixture.service.run(fixture.syncInputs(), fixture.environment);

    expect(error).toBeInstanceOf(SyncSpecFetchFailedException);
    expect(error).toMatchObject({ exitCode: 1, reason: 'the server answered 503' });
    expect(fixture.api.listPulls('o', 'r')).toHaveLength(0);
  });
});
