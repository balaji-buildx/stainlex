import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IBuildOutcome, IBuildRequest } from '@stainlex/core';
import { FailOnThreshold } from '@stainlex/diagnostics';
import { configHashTrailerKey, generatorTrailerKey, specHashTrailerKey } from '@stainlex/repo';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { eventPathVariable } from '../constants/build-mode.constant.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import { BuildModeService } from './build-mode.service.js';

const emptyOutcome: IBuildOutcome = {
  diagnostics: [],
  isFailing: false,
  writtenTargets: [],
  failedTargets: [],
  error: null,
};

/** A core whose `build` records its requests instead of running a pipeline. */
class RecordingCore {
  readonly requests: IBuildRequest[] = [];

  build(request: IBuildRequest): Promise<IBuildOutcome> {
    this.requests.push(request);
    return Promise.resolve(emptyOutcome);
  }
}

function createInputs(values: Record<string, string> = {}): IActionInputs {
  return {
    values: new Map(Object.entries(values)),
    failOn: FailOnThreshold.error,
    guessConfig: false,
    ignoredInputs: [],
  };
}

const generatedMessage = [
  'chore: update generated SDK',
  '',
  `${generatorTrailerKey}: 0.0.0`,
  `${specHashTrailerKey}: ${'a'.repeat(32)}`,
  `${configHashTrailerKey}: ${'b'.repeat(32)}`,
].join('\n');

describe('BuildModeService', () => {
  let root: string;
  let core: RecordingCore;
  let service: BuildModeService;

  /** Writes a push event whose head commit has this message, and names it in an environment. */
  function pushEnvironment(message: string): NodeJS.ProcessEnv {
    const eventPath = join(root, 'event.json');
    writeFileSync(eventPath, JSON.stringify({ head_commit: { id: 'abc', message } }));
    return { [eventPathVariable]: eventPath };
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-build-mode-spec-'));
    core = new RecordingCore();
    service = new BuildModeService(core, '/checkout');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('builds with --integrate --push on a push of a person’s commit', async () => {
    await service.run(
      createInputs({ config_path: 'sdk/stainless.yml', oas_path: 'api/openapi.yml' }),
      pushEnvironment('feat: add an endpoint'),
    );

    expect(core.requests).toEqual([
      expect.objectContaining({
        startDirectory: '/checkout',
        configOverride: 'sdk/stainless.yml',
        specOverrides: ['api/openapi.yml'],
        failOn: FailOnThreshold.error,
        isIntegrating: true,
        isPushing: true,
        isResuming: false,
      }),
    ]);
  });

  it('skips a push whose head commit carries all three generator trailers', async () => {
    const diagnostics = await service.run(createInputs(), pushEnvironment(generatedMessage));

    expect(diagnostics).toEqual([]);
    expect(core.requests).toEqual([]);
  });

  it('still builds when a commit quotes only some of the trailers', async () => {
    const partial = `feat: x\n\n${generatorTrailerKey}: 0.0.0\n${specHashTrailerKey}: ${'a'.repeat(32)}`;

    await service.run(createInputs(), pushEnvironment(partial));

    expect(core.requests).toHaveLength(1);
  });

  it('builds when no event file is named, as on a manual dispatch', async () => {
    await service.run(createInputs(), {});
    await service.run(createInputs(), { [eventPathVariable]: '' });

    expect(core.requests).toHaveLength(2);
  });

  it('builds when the event has no head commit', async () => {
    const eventPath = join(root, 'event.json');
    writeFileSync(eventPath, JSON.stringify({ head_commit: null }));

    await service.run(createInputs(), { [eventPathVariable]: eventPath });

    expect(core.requests).toHaveLength(1);
  });
});
