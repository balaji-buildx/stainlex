import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IChildProcessOutcome, IChildProcessRequest } from '@stainlex/writer-kit';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { SpecBranchMovedException } from '../exceptions/spec-branch-moved.exception.js';
import { SpecPathInvalidException } from '../exceptions/spec-path-invalid.exception.js';
import type { ISpecBranchRequest } from '../interfaces/i-spec-branch-request.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { SpecBranchService } from './spec-branch.service.js';

/** Runs `beforePush` just before the first `git push`, as another writer would between fetch and push. */
class RacingProcessRunner extends RecordingProcessRunner {
  constructor(private readonly beforePush: () => void) {
    super();
  }

  override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    if (request.args.includes('push')) {
      this.beforePush();
    }
    return super.run(request);
  }
}

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-spec-branch-'));
const syncBranch = 'stainlex/spec-sync';

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

describe('SpecBranchService', () => {
  const service = new SpecBranchService(new RecordingProcessRunner(), gitExecutable);
  let remote: string;
  let maintainer: string;
  let workspace: string;
  let counter = 0;

  beforeEach(() => {
    counter += 1;
    remote = join(scratchDirectory, `remote-${String(counter)}.git`);
    git(scratchDirectory, ['init', '--quiet', '--bare', '--initial-branch=main', remote]);
    maintainer = createRepository(scratchDirectory, `maintainer-${String(counter)}`, 'main', [
      ['openapi/spec.yml', 'v0\n'],
      ['README.md', 'readme\n'],
    ]);
    git(maintainer, ['remote', 'add', 'origin', remote]);
    git(maintainer, ['push', '--quiet', 'origin', 'main']);
    git(scratchDirectory, ['clone', '--quiet', remote, `workspace-${String(counter)}`]);
    workspace = join(scratchDirectory, `workspace-${String(counter)}`);
  });

  function request(specText: string, specPath = 'openapi/spec.yml'): ISpecBranchRequest {
    return {
      repositoryPath: workspace,
      baseBranch: 'main',
      syncBranch,
      specPath,
      specText,
      message: { text: 'chore: update the OpenAPI spec', trailers: [] },
    };
  }

  function readRemote(path: string, branch = syncBranch): string {
    return git(remote, ['show', `refs/heads/${branch}:${path}`]);
  }

  it('commits only the spec onto the sync branch and leaves the base branch alone', async () => {
    const mainBefore = git(remote, ['rev-parse', 'refs/heads/main']);

    const commit = (await service.pushSpec(request('v1\n'))).commit;

    expect(commit).toBe(git(remote, ['rev-parse', `refs/heads/${syncBranch}`]));
    expect(readRemote('openapi/spec.yml')).toBe('v1');
    expect(readRemote('README.md')).toBe('readme');
    expect(git(remote, ['rev-parse', 'refs/heads/main'])).toBe(mainBefore);
    expect(git(workspace, ['status', '--porcelain'])).toBe('');
  });

  it('commits nothing when the spec matches what the base branch holds', async () => {
    expect((await service.pushSpec(request('v0\n'))).commit).toBeNull();
    expect(git(remote, ['branch', '--list', syncBranch])).toBe('');
  });

  it('commits nothing a second time, and stacks one commit for a second change', async () => {
    const first = (await service.pushSpec(request('v1\n'))).commit;
    expect((await service.pushSpec(request('v1\n'))).commit).toBeNull();
    expect(git(remote, ['rev-parse', `refs/heads/${syncBranch}`])).toBe(first);

    const second = (await service.pushSpec(request('v2\n'))).commit;

    expect(second).not.toBe(first);
    expect(git(remote, ['rev-parse', `${syncBranch}^`])).toBe(first);
    expect(readRemote('openapi/spec.yml')).toBe('v2');
  });

  it('commits nothing when the base moved on other files and the spec did not change', async () => {
    commitFiles(maintainer, [['CHANGELOG.md', 'news\n']], 'unrelated');
    git(maintainer, ['push', '--quiet', 'origin', 'main']);

    expect((await service.pushSpec(request('v0\n'))).commit).toBeNull();
    expect(git(remote, ['branch', '--list', syncBranch])).toBe('');
  });

  it('commits nothing for an unchanged spec after the base moved past an open sync branch', async () => {
    const first = (await service.pushSpec(request('v1\n'))).commit;
    commitFiles(maintainer, [['CHANGELOG.md', 'news\n']], 'unrelated');
    git(maintainer, ['push', '--quiet', 'origin', 'main']);

    expect((await service.pushSpec(request('v1\n'))).commit).toBeNull();
    expect(git(remote, ['rev-parse', `refs/heads/${syncBranch}`])).toBe(first);
  });

  it('commits nothing for the merged spec when the base then moved', async () => {
    await service.pushSpec(request('v1\n'));
    git(maintainer, ['fetch', '--quiet', 'origin']);
    git(maintainer, ['merge', '--quiet', '--no-edit', `origin/${syncBranch}`]);
    commitFiles(maintainer, [['CHANGELOG.md', 'news\n']], 'unrelated');
    git(maintainer, ['push', '--quiet', 'origin', 'main']);
    const syncTip = git(remote, ['rev-parse', `refs/heads/${syncBranch}`]);

    expect((await service.pushSpec(request('v1\n'))).commit).toBeNull();
    expect(git(remote, ['rev-parse', `refs/heads/${syncBranch}`])).toBe(syncTip);
  });

  it('reports whether a change awaits review, pushed or not', async () => {
    expect((await service.pushSpec(request('v0\n'))).isChangePending).toBe(false);
    expect((await service.pushSpec(request('v1\n'))).isChangePending).toBe(true);
    const held = git(remote, ['rev-parse', `refs/heads/${syncBranch}`]);
    expect(await service.pushSpec(request('v1\n'))).toEqual({
      commit: null,
      isChangePending: true,
      syncTip: held,
      isSyncBranchStale: false,
    });
  });

  it('commits nothing when the spec reverts to the base, and says the sync branch is stale', async () => {
    await service.pushSpec(request('v1\n'));
    const held = git(remote, ['rev-parse', `refs/heads/${syncBranch}`]);

    const outcome = await service.pushSpec(request('v0\n'));

    expect(outcome).toEqual({
      commit: null,
      isChangePending: false,
      syncTip: held,
      isSyncBranchStale: true,
    });
    expect(git(remote, ['rev-parse', `refs/heads/${syncBranch}`])).toBe(held);
  });

  it('raises Repo/SpecBranchMoved and never forces when the sync branch moved before the push', async () => {
    await service.pushSpec(request('v1\n'));
    const racing = new RacingProcessRunner(() => {
      const rival = join(scratchDirectory, `rival-${String(counter)}`);
      git(scratchDirectory, ['clone', '--quiet', remote, rival]);
      git(rival, ['checkout', '--quiet', '-B', syncBranch, `origin/${syncBranch}`]);
      commitFiles(rival, [['openapi/spec.yml', 'rival\n']], 'rival');
      git(rival, ['push', '--quiet', 'origin', syncBranch]);
    });

    const failure: unknown = await new SpecBranchService(racing, gitExecutable)
      .pushSpec(request('v2\n'))
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(SpecBranchMovedException);
    expect(failure).toMatchObject({ code: 'specBranchMoved', exitCode: 1, branch: syncBranch });
    expect(readRemote('openapi/spec.yml')).toBe('rival');
    const pushes = racing.requests.filter((candidate) => candidate.args.includes('push'));
    expect(pushes).toHaveLength(1);
    expect(pushes[0]?.args.join(' ')).not.toMatch(/--force|\s-f\b|\+/);
  });

  it('contains a base branch that moved on, rather than reverting it', async () => {
    await service.pushSpec(request('v1\n'));
    commitFiles(maintainer, [['CHANGELOG.md', 'news\n']], 'later');
    git(maintainer, ['push', '--quiet', 'origin', 'main']);
    const mainTip = git(remote, ['rev-parse', 'refs/heads/main']);

    await service.pushSpec(request('v2\n'));

    expect(readRemote('CHANGELOG.md')).toBe('news');
    expect(readRemote('openapi/spec.yml')).toBe('v2');
    expect(git(remote, ['merge-base', '--is-ancestor', mainTip, `refs/heads/${syncBranch}`])).toBe(
      '',
    );
  });

  it.each(['../spec.yml', '/etc/spec.yml', '.git/config', 'C:/spec.yml', '.'])(
    'refuses the path %s',
    async (specPath) => {
      await expect(service.pushSpec(request('v1\n', specPath))).rejects.toBeInstanceOf(
        SpecPathInvalidException,
      );
    },
  );
});
