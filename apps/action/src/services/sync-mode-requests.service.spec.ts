import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { specSyncBranch } from '../constants/sync-mode.constant.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import { SyncModeFixture } from './sync-mode.spec-support.js';

describe('the action sync mode, deciding when to open a pull request', () => {
  const fixture = new SyncModeFixture();

  beforeEach(async () => {
    await fixture.start();
  });

  afterEach(async () => {
    await fixture.stop();
  });

  function scriptOpenFailure(): void {
    fixture.api.scriptFailure({
      method: 'POST',
      path: '/repos/o/r/pulls',
      status: 500,
      message: 'unavailable',
    });
  }

  function listPullStates(): readonly string[] {
    return fixture.api.listPulls('o', 'r').map((pull) => pull.state);
  }

  function listWritesSince(recordedBefore: number): readonly string[] {
    return fixture.api
      .listRecordedRequests()
      .slice(recordedBefore)
      .filter((request) => request.method !== 'GET')
      .map((request) => `${request.method} ${request.path}`);
  }

  function run(): Promise<IActionModeOutcome> {
    return fixture.service.run(fixture.syncInputs(), fixture.environment);
  }

  async function closeFirstPull(): Promise<void> {
    await fixture.fake.send('PATCH', '/repos/o/r/pulls/1', { state: 'closed' });
  }

  it('opens the pull request on a retry when the first open failed', async () => {
    fixture.specBody = 'v1\n';
    scriptOpenFailure();
    const failed = await run();
    expect(failed.error).not.toBeNull();
    expect(fixture.api.listPulls('o', 'r')).toHaveLength(0);
    const tip = fixture.readRemoteTip(specSyncBranch);

    const retried = await run();

    expect(retried.error).toBeNull();
    expect(fixture.api.listPulls('o', 'r')).toHaveLength(1);
    expect(fixture.readRemoteTip(specSyncBranch)).toBe(tip);
  });

  it('opens one on a rerun when v1 merged, v2 was pushed and the open failed', async () => {
    fixture.specBody = 'v1\n';
    await run();
    await closeFirstPull();
    fixture.mergeSpecIntoMain('v1\n');
    fixture.specBody = 'v2\n';
    scriptOpenFailure();
    const failed = await run();
    expect(failed.error).not.toBeNull();
    expect(listPullStates()).toEqual(['closed']);

    const retried = await run();

    expect(retried.error).toBeNull();
    expect(listPullStates()).toEqual(['closed', 'open']);
    expect(fixture.readRemoteSpec()).toBe('v2');

    await run();
    expect(listPullStates()).toEqual(['closed', 'open']);
  });

  it('does nothing when the request at the sync tip was closed', async () => {
    fixture.specBody = 'v1\n';
    await run();
    await closeFirstPull();
    const tip = fixture.readRemoteTip(specSyncBranch);
    const recordedBefore = fixture.api.listRecordedRequests().length;

    await run();

    expect(listPullStates()).toEqual(['closed']);
    expect(fixture.readRemoteTip(specSyncBranch)).toBe(tip);
    expect(listWritesSince(recordedBefore)).toEqual([]);
  });

  it('opens a new one for a new change after one was closed at an older commit', async () => {
    fixture.specBody = 'v1\n';
    await run();
    await closeFirstPull();

    fixture.specBody = 'v2\n';
    await run();

    expect(listPullStates()).toEqual(['closed', 'open']);
  });

  it('leaves the branch and its open request alone, and raises a Note, when the spec reverts to the base', async () => {
    fixture.specBody = 'v1\n';
    await run();
    const tip = fixture.readRemoteTip(specSyncBranch);
    const recordedBefore = fixture.api.listRecordedRequests().length;
    fixture.specBody = 'v0\n';

    const outcome = await run();

    expect(outcome.error).toBeNull();
    expect(outcome.diagnostics).toHaveLength(1);
    expect(outcome.diagnostics[0]).toMatchObject({
      code: 'Action/SyncBranchStale',
      severity: 'note',
    });
    expect(outcome.diagnostics[0]?.message).toContain(specSyncBranch);
    expect(fixture.readRemoteTip(specSyncBranch)).toBe(tip);
    expect(listWritesSince(recordedBefore)).toEqual([]);
    expect(listPullStates()).toEqual(['open']);
  });
});
