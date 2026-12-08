import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { AstMergeService, AstMergeVerdict, mergeGrammarSources } from '@stainlex/repo';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';

import { resolveSuiteScratchRoot, testTimeoutMs } from './e2e-support.js';
import { F37SdkRepository } from './m6-f37-sdk-repository.js';
import { runGit } from './m6-f37-suite-support.js';

/**
 * Measurements of what the AST merge and the merge chain cost (M6b task 570), pinned as they are
 * today. F37's 2026-11-16 note records each; the clean merge that stopped compiling is now caught by
 * post-merge vetting (570-V), so its case pins the review instead.
 */

const scratchRoot = resolveSuiteScratchRoot('m6-f37-merge-costs');

/** The AST merge, wired as the merge chain's conflict resolution wires it. */
const astMerge = AstMergeService.create();

/**
 * Merges three versions of one file with the shipped grammar for its extension.
 *
 * @param path - the file's path, whose extension picks the grammar.
 * @param versions - the base, ours (with custom code) and theirs (the new generated file).
 * @returns the verdict.
 */
async function measureVerdict(
  path: string,
  versions: readonly [string, string, string],
): Promise<AstMergeVerdict> {
  const source = mergeGrammarSources.find(({ extensions }) =>
    extensions.some((extension) => path.endsWith(extension)),
  );
  if (source === undefined) {
    throw new Error(`no grammar covers ${path}`);
  }
  const [base, ours, theirs] = versions;
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const request = { path, target: 'measure', base, ours, theirs };
  return astMerge.merge(await source.load(), request, collector).verdict;
}

/**
 * A generated file as the TypeScript target writes it: the version line, then declarations.
 *
 * @param version - the generator version on the header line.
 * @returns the file's text.
 */
function generatedTypeScript(version: string): string {
  return [
    `// File generated from our OpenAPI spec by stainlex ${version}.`,
    '',
    "import { APIResource } from '../core/resource';",
    '',
    'export class Accounts extends APIResource {}',
    '',
    'export interface Account {',
    '  id: string;',
    '}',
    '',
  ].join('\n');
}

/**
 * A generated Python module: the version line, then declarations.
 *
 * @param version - the generator version on the header line.
 * @returns the file's text.
 */
function generatedPython(version: string): string {
  return [
    `# File generated from our OpenAPI spec by stainlex ${version}.`,
    '',
    'from ._models import BaseModel',
    '',
    '',
    'class Account(BaseModel):',
    '    id: str',
    '',
  ].join('\n');
}

describe('F37 merge costs, measured (task 570)', () => {
  afterEach(() => {
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  it('measures: a generator version-line change leaves a custom top-level TypeScript addition unresolved', async () => {
    const base = generatedTypeScript('0.0.0');
    const custom = '\nexport function greet(account: Account): string {\n  return account.id;\n}\n';

    const verdict = await measureVerdict('src/resources/accounts.ts', [
      base,
      `${base}${custom}`,
      generatedTypeScript('0.0.1'),
    ]);

    expect(verdict).toBe(AstMergeVerdict.unsafeResult);
    const fieldAdded = base.replace('  id: string;\n', '  id: string;\n  name: string;\n');
    expect(
      await measureVerdict('src/resources/accounts.ts', [base, `${base}${custom}`, fieldAdded]),
    ).toBe(AstMergeVerdict.resolved);
  });

  it('measures: a generator version-line change leaves a custom top-level Python addition unresolved', async () => {
    const base = generatedPython('0.0.0');
    const custom = '\n\ndef greet(account: Account) -> str:\n    return account.id\n';

    const verdict = await measureVerdict('src/acme/types/account.py', [
      base,
      `${base}${custom}`,
      generatedPython('0.0.1'),
    ]);

    expect(verdict).toBe(AstMergeVerdict.unsafeResult);
    const fieldAdded = base.replace('    id: str\n', '    id: str\n    name: str\n');
    expect(
      await measureVerdict('src/acme/types/account.py', [base, `${base}${custom}`, fieldAdded]),
    ).toBe(AstMergeVerdict.resolved);
  });

  it('measures: a generated __all__ reorder beside a custom export is refused', async () => {
    const exportsOf = (names: readonly string[]): string =>
      `__all__ = [\n${names.map((name) => `    "${name}",\n`).join('')}]\n`;

    const verdict = await measureVerdict('src/acme/__init__.py', [
      exportsOf(['a', 'b', 'z']),
      exportsOf(['a', 'b', 'custom', 'z']),
      exportsOf(['b', 'a', 'z']),
    ]);

    expect(verdict).toBe(AstMergeVerdict.unsafeResult);
  });

  it(
    'vets a file git merges cleanly: a pick that stops custom code compiling goes to review with a diagnostic',
    async () => {
      const repository = await F37SdkRepository.create(join(scratchRoot, 'clean-merge'));
      try {
        const api = (name: string): string =>
          `export function ${name}(): string[] {\n  return [];\n}\n`;
        const first = writeTree('first', { 'src/api.ts': api('listAccounts') });
        const renamed = writeTree('renamed', { 'src/api.ts': api('listAllAccounts') });
        await repository.regenerate({
          tree: first,
          specHash: 'a'.repeat(32),
          configHash: 'c'.repeat(32),
        });
        repository.commitByHand(
          'next',
          (worktree) =>
            F37SdkRepository.writeFile(
              worktree,
              'src/lib/report.ts',
              "import { listAccounts } from '../api';\n\nexport const accountCount = listAccounts().length;\n",
            ),
          'count accounts',
        );

        const nextBefore = repository.git(['rev-parse', 'next']);

        const regeneration = await repository.regenerate({
          tree: renamed,
          specHash: 'b'.repeat(32),
          configHash: 'c'.repeat(32),
        });

        expect(regeneration).toMatchObject({ isIntegrated: true });
        expect([...regeneration.codes].sort()).toEqual([
          'Repo/ConflictPrOpened',
          'Repo/MergeVetFailed',
        ]);
        const remoteTip = (branch: string): string =>
          runGit(repository.remote, ['rev-parse', branch]);
        expect(remoteTip('next')).toBe(nextBefore);
        expect(repository.git(['rev-parse', 'next'])).toBe(nextBefore);
        expect(remoteTip('generated')).toBe(regeneration.committedGenerated);
        expect(remoteTip('generated--merge-conflict')).toBe(regeneration.committedGenerated);
        expect(
          repository.api
            .listPulls('acme', 'acme-sdk')
            .map(({ state, head, base }) => [state, head.ref, base.ref]),
        ).toEqual([['open', 'generated--merge-conflict', 'integrated--merge-conflict']]);
        const checkout = join(scratchRoot, 'next-checkout');
        repository.git(['worktree', 'add', '--quiet', '--detach', checkout, 'next']);
        expect(typeCheck(checkout, ['src/api.ts', 'src/lib/report.ts'])).toEqual([]);
      } finally {
        await repository.stop();
      }
    },
    testTimeoutMs,
  );
});

/**
 * Writes a generator output tree.
 *
 * @param name - its directory under the suite's scratch root.
 * @param files - each file's text, by repo-relative path.
 * @returns the tree's directory.
 */
function writeTree(name: string, files: Readonly<Record<string, string>>): string {
  const tree = join(scratchRoot, 'trees', name);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(tree, path)), { recursive: true });
    writeFileSync(join(tree, path), text);
  }
  return tree;
}

/**
 * Type-checks files of a checkout with the TypeScript compiler, as a target's build would.
 *
 * @param checkout - the directory.
 * @param paths - the files, repo-relative.
 * @returns the code of every error the compiler reports.
 */
function typeCheck(checkout: string, paths: readonly string[]): readonly number[] {
  const program = ts.createProgram(
    paths.map((path) => join(checkout, path)),
    { noEmit: true, strict: true, types: [], lib: ['lib.es2020.d.ts'] },
  );
  return ts.getPreEmitDiagnostics(program).map(({ code }) => code);
}
