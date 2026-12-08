import { childProcessKillGraceMs, EnvService } from '@stainlex/core';
import { describe, expect, it } from 'vitest';

import { GoRefusingChildProcessService } from './preview-build-pipeline.js';

describe('GoRefusingChildProcessService (M7 task 635)', () => {
  it('refuses to start a Go tool, so a preview build never runs go outside the offline environment', () => {
    const service = new GoRefusingChildProcessService(new EnvService(), childProcessKillGraceMs);

    for (const command of ['C:/Program Files/Go/bin/go.exe', '/usr/local/go/bin/go', 'gofmt']) {
      expect(() =>
        service.run({
          command,
          args: ['vet', './...'],
          cwd: '.',
          environment: {},
          timeoutMs: 1_000,
          outputLimitChars: 1_000,
          isEnvironmentIsolated: false,
        }),
      ).toThrow(`the preview build started ${command} outside OfflineGoProcessRunner`);
    }
  });
});
