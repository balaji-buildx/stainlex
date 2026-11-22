import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IChildProcessOutcome, IChildProcessRequest } from '@stainlex/writer-kit';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import type { IBranchFilesRequest } from '../interfaces/i-branch-files-request.js';
import { BranchFilesService } from './branch-files.service.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';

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

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-branch-files-'));
const headBranch = 'release-please--branches--main--changes--next';

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

describe('BranchFilesService', () => {
  const service = new BranchFilesService(new RecordingProcessRunner(), gitExecutable);
  let remote: string;
  let maintainer: string;
  let workspace: string;
  let counter = 0;

  beforeEach(() => {
    counter += 1;
    remote = join(scratchDirectory, `remote-${String(counter)}.git`);
    git(scratchDirectory, ['init', '--quiet', '--bare', '--initial-branch=main', remote]);
    maintainer = createRepository(scratchDirectory, `maintainer-${String(counter)}`, 'next', [
      ['src/version.ts', "export const VERSION = '0.1.0';\n"],
      ['README.md', 'readme\n'],
    ]);
    git(maintainer, ['remote', 'add', 'origin', remote]);
    git(maintainer, ['push', '--quiet', 'origin', 'next', 'next:main']);
    git(scratchDirectory, [
      'clone',
      '--quiet',
      '--branch',
      'next',
      remote,
      `ws-${String(counter)}`,
    ]);
    workspace = join(scratchDirectory, `ws-${String(counter)}`);
  });

  function request(version: string): IBranchFilesRequest {
    git(workspace, ['fetch', '--quiet', '--prune', 'origin']);
    return {
      repositoryPath: workspace,
      sourceCommit: git(workspace, ['rev-parse', 'refs/remotes/origin/next']),
      requiredAncestor: git(workspace, ['rev-parse', 'refs/remotes/origin/main']),
      headBranch,
      files: [
        { path: 'CHANGELOG.md', content: `# Changelog\n\n## ${version}\n` },
        { path: 'src/version.ts', content: `export const VERSION = '${version}';\n` },
      ],
      message: { text: `release: ${version}`, trailers: [] },
    };
  }

  function readRemote(path: string): string {
    return git(remote, ['show', `refs/heads/${headBranch}:${path}`]);
  }

  it("creates the head branch from the source branch's tree with the files replaced", async () => {
    const nextTip = git(remote, ['rev-parse', 'refs/heads/next']);

    const outcome = await service.pushFiles(request('0.2.0'));

    expect(outcome).toEqual({ commit: expect.any(String) as string, isRejected: false });
    expect(readRemote('CHANGELOG.md')).toBe('# Changelog\n\n## 0.2.0');
    expect(readRemote('src/version.ts')).toBe("export const VERSION = '0.2.0';");
    expect(readRemote('README.md')).toBe('readme');
    expect(git(remote, ['rev-parse', `${headBranch}^`])).toBe(nextTip);
    expect(git(remote, ['rev-parse', 'refs/heads/next'])).toBe(nextTip);
  });

  it('keeps the executable mode of a file it replaces', async () => {
    git(maintainer, ['update-index', '--chmod=+x', 'src/version.ts']);
    git(maintainer, ['commit', '--quiet', '-m', 'chore: make the version script executable']);
    git(maintainer, ['push', '--quiet', 'origin', 'next']);

    await service.pushFiles(request('0.2.0'));

    expect(git(remote, ['ls-tree', headBranch, '--', 'src/version.ts'])).toMatch(/^100755 /);
    expect(git(remote, ['ls-tree', headBranch, '--', 'CHANGELOG.md'])).toMatch(/^100644 /);
  });

  it('commits nothing when the head branch already holds the tree', async () => {
    const first = await service.pushFiles(request('0.2.0'));

    const second = await service.pushFiles(request('0.2.0'));

    expect(second).toEqual({ commit: null, isRejected: false });
    expect(git(remote, ['rev-parse', `refs/heads/${headBranch}`])).toBe(first.commit);
  });

  it('stacks on the head branch, and merges in a source branch that moved, so the push fast-forwards', async () => {
    const first = await service.pushFiles(request('0.2.0'));
    commitFiles(maintainer, [['src/feature.ts', 'feature\n']], 'feat: a feature');
    git(maintainer, ['push', '--quiet', 'origin', 'next']);
    const nextTip = git(remote, ['rev-parse', 'refs/heads/next']);

    const second = await service.pushFiles(request('0.3.0'));

    expect(second.isRejected).toBe(false);
    expect(git(remote, ['rev-parse', `${headBranch}^1`])).toBe(first.commit);
    expect(git(remote, ['rev-parse', `${headBranch}^2`])).toBe(nextTip);
    expect(readRemote('src/feature.ts')).toBe('feature');
    expect(readRemote('src/version.ts')).toBe("export const VERSION = '0.3.0';");
  });

  it.each([
    ['kept', false],
    ['deleted', true],
  ])(
    'contains the base branch after a squash merge, so the next head merges cleanly, with the head branch %s',
    async (_case, isHeadDeleted) => {
      commitFiles(maintainer, [['src/feature.ts', 'feature v1\n']], 'feat: a feature');
      git(maintainer, ['push', '--quiet', 'origin', 'next']);
      const first = await service.pushFiles(request('0.2.0'));
      const squash = git(remote, [
        'commit-tree',
        `${String(first.commit)}^{tree}`,
        '-p',
        'refs/heads/main',
        '-m',
        'release: 0.2.0 (#1)',
      ]);
      git(remote, ['update-ref', 'refs/heads/main', squash]);
      if (isHeadDeleted) {
        git(remote, ['update-ref', '-d', `refs/heads/${headBranch}`]);
      }
      commitFiles(maintainer, [['src/feature.ts', 'feature v2\n']], 'fix: mend the feature');
      git(maintainer, ['push', '--quiet', 'origin', 'next']);

      const second = await service.pushFiles(request('0.2.1'));

      expect(second.isRejected).toBe(false);
      git(remote, ['merge-base', '--is-ancestor', squash, `refs/heads/${headBranch}`]);
      const merged = git(remote, ['merge-tree', '--write-tree', 'main', headBranch]);
      expect(merged).toBe(git(remote, ['rev-parse', `${headBranch}^{tree}`]));
      expect(readRemote('src/feature.ts')).toBe('feature v2');
      expect(readRemote('src/version.ts')).toBe("export const VERSION = '0.2.1';");
    },
  );

  it('reports a head branch that moved before the push and never forces it', async () => {
    await service.pushFiles(request('0.2.0'));
    const racing = new RacingProcessRunner(() => {
      const rival = join(scratchDirectory, `rival-${String(counter)}`);
      git(scratchDirectory, ['clone', '--quiet', remote, rival]);
      git(rival, ['checkout', '--quiet', '-B', headBranch, `origin/${headBranch}`]);
      commitFiles(rival, [['CHANGELOG.md', 'rival\n']], 'rival');
      git(rival, ['push', '--quiet', 'origin', headBranch]);
    });

    const outcome = await new BranchFilesService(racing, gitExecutable).pushFiles(request('0.3.0'));

    expect(outcome).toEqual({ commit: null, isRejected: true });
    expect(readRemote('CHANGELOG.md')).toBe('rival');
    const pushes = racing.requests.filter((candidate) => candidate.args.includes('push'));
    expect(pushes).toHaveLength(1);
    expect(pushes[0]?.args.join(' ')).not.toMatch(/--force|\s-f\b|\+/);
  });

  it('lists the branches the remote held at the last fetch, by name', async () => {
    await service.pushFiles(request('0.2.0'));
    git(workspace, ['fetch', '--quiet', 'origin']);

    expect(await service.listRemoteBranches(workspace)).toEqual(['main', 'next', headBranch]);
  });
});
