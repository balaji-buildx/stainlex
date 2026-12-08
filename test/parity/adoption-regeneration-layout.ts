import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { layCustomCode } from './adoption-custom-code.js';
import { readManifestVersion } from './adoption-regeneration-baseline.js';
import {
  commitAll,
  customerAuthor,
  generatedAuthor,
  git,
  gitAs,
} from './adoption-regeneration-git.js';
import type { IRegenerationLayout } from './interfaces/i-regeneration-layout.js';
import { repositoryRoot } from './parity-run-support.js';

/**
 * Commits G0 on `generated` and N0 on `next`, tags the release, and makes the bare mirror the
 * working clone follows.
 *
 * @param layout - where the repository lives and what it is built from.
 * @param g0Tree - G0's tree.
 * @returns G0 and N0, as the mirror holds them.
 */
export function writeBranches(layout: IRegenerationLayout, g0Tree: string): [string, string] {
  const { fixture, workingPath, mirrorPath, root, overlayAnchors } = layout;
  mkdirSync(workingPath, { recursive: true });
  gitAs(workingPath, generatedAuthor, ['init', '--quiet', '--initial-branch=generated']);
  cpSync(g0Tree, workingPath, { recursive: true });
  gitAs(workingPath, generatedAuthor, ['add', '--all']);
  gitAs(workingPath, generatedAuthor, ['commit', '--quiet', '-m', 'chore: update generated SDK']);
  gitAs(workingPath, customerAuthor, ['checkout', '--quiet', '-b', 'next']);
  layCustomCode(workingPath, {
    realDirectories: fixture.realCustomDirectories,
    pinnedTree: join(repositoryRoot, fixture.pinnedTree),
    overlayLanguage: fixture.overlayLanguage,
    ...overlayAnchors,
  });
  commitAll(workingPath, 'feat: custom code');
  for (const file of fixture.releaseFiles) {
    cpSync(join(repositoryRoot, fixture.pinnedTree, file), join(workingPath, file));
  }
  const version = readManifestVersion(join(repositoryRoot, fixture.pinnedTree));
  commitAll(workingPath, `release: ${version}`);
  gitAs(workingPath, customerAuthor, ['tag', '--annotate', `v${version}`, '-m', 'release']);
  mkdirSync(join(mirrorPath, '..'), { recursive: true });
  git(root, ['clone', '--quiet', '--mirror', workingPath, mirrorPath]);
  git(mirrorPath, ['config', 'receive.denyNonFastForwards', 'true']);
  git(workingPath, ['remote', 'add', 'origin', mirrorPath]);
  git(workingPath, ['fetch', '--quiet', 'origin']);
  return [git(mirrorPath, ['rev-parse', 'generated']), git(mirrorPath, ['rev-parse', 'next'])];
}
