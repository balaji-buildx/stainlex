import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import {
  diagnosticCatalogue,
  DiagnosticSuppressionService,
  type ISuppressionRule,
  SuppressionKind,
} from '@stainlex/diagnostics';
import { GitRepositoryService } from '@stainlex/repo';
import {
  BreakingClassifierService,
  type IPublicSurface,
  SurfaceDiffService,
  TypeScriptCompatibilityRules,
  TypeScriptSurfaceReader,
} from '@stainlex/surface';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IReleaseBreakRequest } from '../interfaces/i-release-break-request.js';
import { ReleaseBreakDetectionService } from './release-break-detection.service.js';
import { gitExecutable, SpawnProcessRunner } from './spawn-process-runner.spec-support.js';

const baseSource =
  'export function create(name: string): string;\nexport function list(): string[];\n';
const headSource =
  'export function create(name: string): string;\nexport function search(): string[];\n';

const service = new ReleaseBreakDetectionService(
  new GitRepositoryService(new SpawnProcessRunner(), gitExecutable),
  new BreakingClassifierService(new SurfaceDiffService(), [new TypeScriptCompatibilityRules()]),
  new DiagnosticSuppressionService(diagnosticCatalogue),
);

let repositoryPath = '';

/** Runs git in the scratch repository under a fixed identity; fails on a non-zero exit. */
function git(args: readonly string[]): void {
  const child = spawnSync(gitExecutable, args, {
    cwd: repositoryPath,
    encoding: 'utf8',
    env: {
      GIT_AUTHOR_NAME: 'stainlex fixture',
      GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
      GIT_COMMITTER_NAME: 'stainlex fixture',
      GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
    },
  });
  if (child.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${child.stderr}`);
  }
}

/** Commits a one-file TypeScript SDK whose entry declares `source`. */
function commitSdk(source: string, message: string): void {
  writeFileSync(
    join(repositoryPath, 'package.json'),
    '{ "name": "acme", "types": "index.d.ts" }\n',
  );
  writeFileSync(join(repositoryPath, 'index.d.ts'), source);
  git(['add', '--all']);
  git(['commit', '--quiet', '-m', message]);
}

/** A `diagnostics.ignored` entry acknowledging one surface break. */
const acknowledge = (symbol: string, reason: string | null): ISuppressionRule => ({
  code: 'Breaking/SurfaceChanged',
  kind: SuppressionKind.location,
  value: symbol,
  target: null,
  reason,
  ruleLocation: null,
});

const requestFor = (overrides: Partial<IReleaseBreakRequest> = {}): IReleaseBreakRequest => ({
  repositoryPath,
  baseRevision: 'v1.3.0',
  headRevision: 'next',
  reader: new TypeScriptSurfaceReader(),
  suppressionRules: [],
  ...overrides,
});

beforeEach(() => {
  repositoryPath = mkdtempSync(join(tmpdir(), 'stainlex-release-breaks-spec-'));
  mkdirSync(repositoryPath, { recursive: true });
  git(['init', '--quiet', '--initial-branch=main']);
  commitSdk(baseSource, 'release: 1.3.0');
  git(['tag', 'v1.3.0']);
  git(['checkout', '--quiet', '-b', 'next']);
  commitSdk(headSource, 'fix(api): api update');
});

afterEach(() => {
  rmSync(repositoryPath, { recursive: true, force: true });
});

describe('ReleaseBreakDetectionService', () => {
  it('lists each breaking change (here list renamed to search) between the last release tag and next, with no reason when unacknowledged', async () => {
    const breaks = await service.detectBreaks(requestFor());

    expect(breaks).toEqual([{ symbol: 'typescript:search', reason: null }]);
  });

  it('gives an acknowledged break the reason of the diagnostics.ignored entry', async () => {
    const breaks = await service.detectBreaks(
      requestFor({ suppressionRules: [acknowledge('typescript:search', 'renamed to search')] }),
    );

    expect(breaks).toEqual([{ symbol: 'typescript:search', reason: 'renamed to search' }]);
  });

  it('lists nothing when next only adds to the surface', async () => {
    commitSdk(`${headSource}export function list(): string[];\n`, 'feat(api): api update');

    expect(await service.detectBreaks(requestFor())).toEqual([]);
  });

  it('lists nothing, reading no revision, when nothing was released yet', async () => {
    const breaks = await service.detectBreaks(
      requestFor({ baseRevision: null, repositoryPath: join(repositoryPath, 'missing') }),
    );

    expect(breaks).toEqual([]);
  });

  it('reads one side at a time, so a failing side surfaces its own error and nothing is left writing', async () => {
    const reads: string[] = [];
    class FailingHeadReader extends TypeScriptSurfaceReader {
      override async read(sdkDirectory: string): Promise<IPublicSurface> {
        const side = basename(sdkDirectory);
        if (side === 'head') {
          throw new Error('the head cannot be read');
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
        reads.push(side);
        return super.read(sdkDirectory);
      }
    }

    await expect(
      service.detectBreaks(requestFor({ reader: new FailingHeadReader() })),
    ).rejects.toThrow('the head cannot be read');
    expect(reads).toEqual(['base']);
  });

  it('leaves the repository as it was: same branch and an empty status', async () => {
    await service.detectBreaks(requestFor());

    const status = spawnSync(gitExecutable, ['status', '--porcelain', '--branch'], {
      cwd: repositoryPath,
      encoding: 'utf8',
    });
    expect(status.stdout).toBe('## next\n');
  });
});
