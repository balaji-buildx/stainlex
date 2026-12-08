import { describe, expect, it } from 'vitest';

import { findTargetsNamingRepository } from './target-repository.constant.js';

describe('findTargetsNamingRepository', () => {
  it('matches owner/repo ignoring case and the #branch, in ordinal order of the names', () => {
    const targets = {
      typescript: { production_repo: 'Acme/Sdk#next' },
      python: { production_repo: 'acme/sdk' },
      go: { production_repo: 'acme/other' },
      java: {},
    };

    expect(findTargetsNamingRepository(targets, 'acme/SDK')).toEqual(['python', 'typescript']);
  });

  it('returns nothing when no target names the repository, or the section is absent', () => {
    expect(findTargetsNamingRepository({ go: { production_repo: 'acme/x' } }, 'acme/sdk')).toEqual(
      [],
    );
    expect(findTargetsNamingRepository(undefined, 'acme/sdk')).toEqual([]);
    expect(findTargetsNamingRepository({ go: { production_repo: '#main' } }, '')).toEqual([]);
  });
});
