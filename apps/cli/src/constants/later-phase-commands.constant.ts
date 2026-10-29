import type { ILaterPhaseCommand } from '../interfaces/i-later-phase-command.js';

/**
 * Every command in F42's table other than `build` and `lint`, with the feature that owns it and that
 * feature's phase (each `wiki/02-spec/f*.md` page's `phase:` frontmatter).
 *
 * @remarks
 * Declared so each one answers "lands in phase N" with exit `2`, instead of the generic unknown
 * command error that would suggest the command does not exist at all.
 */
export const laterPhaseCommands: readonly ILaterPhaseCommand[] = [
  { name: 'init', feature: 'F9', phase: 2 },
  { name: 'preview', feature: 'F40', phase: 2 },
  { name: 'diff', feature: 'F41', phase: 2 },
  { name: 'conformance', feature: 'F20', phase: 1 },
  { name: 'schema', feature: 'F2', phase: 1 },
  { name: 'spec', feature: 'F5', phase: 1 },
  { name: 'release', feature: 'F38', phase: 2 },
  { name: 'migrate', feature: 'F46', phase: 2 },
  { name: 'adopt', feature: 'F46', phase: 2 },
  { name: 'workspace', feature: 'F2', phase: 1 },
  { name: 'studio', feature: 'F43', phase: 3 },
  { name: 'lsp', feature: 'F44', phase: 3 },
];
