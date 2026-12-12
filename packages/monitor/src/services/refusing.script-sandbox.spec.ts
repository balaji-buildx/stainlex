import { describe, expect, it } from 'vitest';

import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { ScriptPhase } from '../enums/script-phase.enum.js';
import { RefusingScriptSandbox } from './refusing.script-sandbox.js';

describe('RefusingScriptSandbox', () => {
  it('fails the step with a script outcome that names the runner', async () => {
    const outcome = await new RefusingScriptSandbox().runScript({
      source: 'assert(true)',
      phase: ScriptPhase.after,
      allowedHosts: [],
      context: {
        variables: { a: '1' },
        request: {
          body: '',
          form: {},
          headers: {},
          host: 'api.example.test',
          method: 'GET',
          params: {},
          path: '/',
          scheme: 'https',
          sizeBytes: 0,
          url: 'https://api.example.test/',
        },
        response: null,
      },
      timeoutMs: 1000,
      deadlineMs: 1000,
    });
    expect(outcome.failure).toEqual({
      kind: MonitorFailureKind.script,
      reason: 'scripts are not supported on this runner',
    });
    expect(outcome.variables).toEqual({ a: '1' });
  });
});
