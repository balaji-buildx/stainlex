import { tmpdir } from 'node:os';

import { describe, expect, it } from 'vitest';

import { createReleaseModeParts } from '../action.module.js';
import { ActionInputService } from './action-input.service.js';

const finder = createReleaseModeParts(new ActionInputService(), tmpdir()).releaseBreakFinder;

describe('ReleaseBreakFinderService', () => {
  it.each(['java', 'kotlin', 'ruby'])(
    'reports that detection cannot run for %s, a target with no surface reader',
    async (name) => {
      const breaks = await finder.findBreaks({
        repositoryPath: tmpdir(),
        baseRevision: 'v1.2.3',
        headRevision: 'f'.repeat(40),
        targetName: name,
        suppressionRules: [],
      });

      expect(breaks).toBeNull();
    },
  );

  it.each(['typescript', 'node', 'python', 'go'])(
    'detects for %s, which has a reader: nothing to break before a first release',
    async (name) => {
      const breaks = await finder.findBreaks({
        repositoryPath: tmpdir(),
        baseRevision: null,
        headRevision: 'f'.repeat(40),
        targetName: name,
        suppressionRules: [],
      });

      expect(breaks).toEqual([]);
    },
  );
});
