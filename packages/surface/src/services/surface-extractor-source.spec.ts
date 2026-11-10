import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import ts from 'typescript';
import { afterAll, describe, expect, it } from 'vitest';

import { extractSurface } from './surface-extractor.js';

/** The fixture SDK written as source, which leaves several types to inference. */
const sourceDirectory = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'test',
  'fixtures',
  'parity-surface-ts',
);

/** Where the fixture's declarations are emitted, removed after the spec. */
const declarationDirectory = mkdtempSync(join(tmpdir(), 'stainlex-surface-'));

/**
 * Emits the fixture's declaration files, as a published package ships them.
 *
 * @returns the emitted entry's path.
 */
function emitDeclarations(): string {
  const program = ts.createProgram([join(sourceDirectory, 'index.ts')], {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    skipLibCheck: true,
    types: [],
    declaration: true,
    emitDeclarationOnly: true,
    outDir: declarationDirectory,
  });
  const emitted = program.emit();
  if (emitted.emitSkipped) {
    throw new Error('The fixture declarations were not emitted.');
  }
  return join(declarationDirectory, 'index.d.ts');
}

afterAll(() => {
  rmSync(declarationDirectory, { recursive: true, force: true });
});

describe('surface extractor: a source entry and its emitted declarations', () => {
  it('give the same surface model', () => {
    const fromSource = extractSurface(join(sourceDirectory, 'index.ts'));
    const fromDeclarations = extractSurface(emitDeclarations());
    expect(fromSource.exports.map((entry) => entry.path)).toContain('Client.ItemsResource');
    expect(fromSource.resourceMethods.map((method) => method.path)).toEqual([
      'items.count',
      'items.retrieve',
      'items.stream',
    ]);
    expect(fromDeclarations).toEqual(fromSource);
  });
});
