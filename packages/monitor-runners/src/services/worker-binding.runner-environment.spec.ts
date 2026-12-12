import { describe, expect, it } from 'vitest';

import { InMemoryD1Database } from './in-memory-d1.spec-support.js';
import { InMemoryR2Bucket } from './in-memory-r2.spec-support.js';
import { WorkerBindingRunnerEnvironment } from './worker-binding.runner-environment.js';

describe('WorkerBindingRunnerEnvironment (F48, M16 task 1031)', () => {
  it('keeps only string bindings in the environment', () => {
    const environment = new WorkerBindingRunnerEnvironment({
      STAINLEX_MONITOR_DB: new InMemoryD1Database(),
      STAINLEX_MONITOR_REPORT_BUCKET: new InMemoryR2Bucket(),
      STAINLEX_MONITOR_ENVIRONMENT: 'staging',
      SLACK_HOOK: 'https://hooks.slack.test/services/T000/B000/secret-token',
      EMPTY: '',
    });

    expect(environment.read()).toEqual({
      STAINLEX_MONITOR_ENVIRONMENT: 'staging',
      SLACK_HOOK: 'https://hooks.slack.test/services/T000/B000/secret-token',
      EMPTY: '',
    });
  });
});
