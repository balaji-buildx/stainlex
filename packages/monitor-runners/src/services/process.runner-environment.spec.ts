import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProcessRunnerEnvironment } from './process.runner-environment.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('ProcessRunnerEnvironment', () => {
  it('reads every variable the process has set', () => {
    vi.stubEnv('STAINLEX_SPEC_VARIABLE', 'value');

    expect(new ProcessRunnerEnvironment().read()).toMatchObject({
      STAINLEX_SPEC_VARIABLE: 'value',
    });
  });

  it('leaves out a variable that is unset', () => {
    expect(new ProcessRunnerEnvironment().read()).not.toHaveProperty('STAINLEX_SPEC_UNSET');
  });
});
