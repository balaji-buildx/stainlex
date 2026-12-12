import type { IMonitorState, IMonitorStateStore } from '@stainlex/monitor';
import { describe, expect, it } from 'vitest';

import { RoutingMonitorStateStore } from './routing.monitor-state-store.js';

/** A store that records the paths it was asked for. */
class RecordingStateStore implements IMonitorStateStore {
  readonly paths: string[] = [];

  read(path: string): ReturnType<IMonitorStateStore['read']> {
    this.paths.push(path);
    return Promise.resolve({
      state: { schemaVersion: 1, checks: [] },
      problem: null,
      revision: null,
    });
  }

  write(
    path: string,
    _state: IMonitorState,
    _revision: string | null,
  ): ReturnType<IMonitorStateStore['write']> {
    this.paths.push(path);
    return Promise.resolve({ isWritten: true, problem: null, isConflict: false });
  }
}

describe('RoutingMonitorStateStore (F48, M16 task 1040)', () => {
  it('routes a gs:// path to Cloud Storage and a file path to disk', async () => {
    const cloud = new RecordingStateStore();
    const disk = new RecordingStateStore();
    const store = new RoutingMonitorStateStore(cloud, disk);
    const state: IMonitorState = { schemaVersion: 1, checks: [] };

    await store.read('gs://bucket/state.json');
    await store.write('gs://bucket/state.json', state, '3');
    await store.read('/var/state.json');
    await store.write('relative/state.json', state, null);

    expect(cloud.paths).toEqual(['gs://bucket/state.json', 'gs://bucket/state.json']);
    expect(disk.paths).toEqual(['/var/state.json', 'relative/state.json']);
  });
});
