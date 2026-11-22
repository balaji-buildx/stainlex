import { describe, expect, it } from 'vitest';

import { defaultReleaseBranch, resolveReleaseBranch } from './release-branch.constant.js';

describe('resolveReleaseBranch (F38)', () => {
  it('takes targets.<t>.publish.release.branch first, even when production_repo names a #branch', () => {
    const targets = {
      go: { production_repo: 'acme/acme-go#release', publish: { release: { branch: 'stable' } } },
    };
    expect(resolveReleaseBranch(targets, 'go')).toBe('stable');
  });

  it('takes the key with no #branch: develop, not main', () => {
    const targets = {
      typescript: {
        production_repo: 'acme/acme-node',
        publish: { release: { branch: 'develop' } },
      },
    };
    expect(resolveReleaseBranch(targets, 'typescript')).toBe('develop');
  });

  it("falls back to production_repo's #branch", () => {
    expect(resolveReleaseBranch({ python: { production_repo: 'acme/py#release' } }, 'python')).toBe(
      'release',
    );
  });

  it('falls back to main for no #branch, an empty #branch, no production_repo and no target block', () => {
    expect(resolveReleaseBranch({ python: { production_repo: 'acme/py' } }, 'python')).toBe('main');
    expect(resolveReleaseBranch({ python: { production_repo: 'acme/py#' } }, 'python')).toBe(
      'main',
    );
    expect(resolveReleaseBranch({ python: { production_repo: null } }, 'python')).toBe('main');
    expect(resolveReleaseBranch({}, 'go')).toBe(defaultReleaseBranch);
    expect(resolveReleaseBranch(undefined, 'go')).toBe('main');
  });
});
