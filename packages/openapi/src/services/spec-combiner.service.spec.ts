import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue, type IDiagnostic } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import { createOpenapiModule } from '../openapi.module.js';

const { specLoaderService } = createOpenapiModule(createSourcePositionsModule().yamlSourceService);

interface ICombineOutcome {
  spec: ISpecDocument | null;
  diagnostics: readonly IDiagnostic[];
}

/**
 * @param fileName - a file under `test/fixtures/openapi/multi-root`.
 * @returns its absolute path.
 */
function rootPath(fileName: string): string {
  return fileURLToPath(
    new URL(`../../../../test/fixtures/openapi/multi-root/${fileName}`, import.meta.url),
  );
}

/**
 * Loads the named roots together, in the order given.
 */
async function combine(...fileNames: string[]): Promise<ICombineOutcome> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = await specLoaderService.load(
    { specPaths: fileNames.map(rootPath), allowRemoteRefs: false },
    collector,
  );
  return { spec, diagnostics: collector.list() };
}

/**
 * @returns the diagnostics with one code.
 */
function withCode(diagnostics: readonly IDiagnostic[], code: string): IDiagnostic[] {
  return diagnostics.filter((diagnostic) => diagnostic.code === code);
}

describe('SpecCombinerService', () => {
  it('f1-acceptance-3: a.yaml and b.yaml both define get /accounts: one OAS/DuplicateOperation naming both files', async () => {
    const { diagnostics } = await combine('a.yaml', 'b.yaml');
    const duplicates = withCode(diagnostics, 'OAS/DuplicateOperation');
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]?.severity).toBe('fatal');
    expect(duplicates[0]?.message).toContain('get /accounts');
    expect(duplicates[0]?.message).toContain('a.yaml:7');
    expect(duplicates[0]?.message).toContain('b.yaml:7');
    expect(duplicates[0]?.location.spec?.file).toMatch(/b\.yaml$/);
  });

  it('identical Account in both roots appears once; a differing Card is OAS/ConflictingComponent at both locations', async () => {
    const { spec, diagnostics } = await combine('a.yaml', 'b.yaml');
    const conflicts = withCode(diagnostics, 'OAS/ConflictingComponent');
    expect(conflicts).toHaveLength(1);
    const cardConflict = conflicts.find((conflict) => conflict.message.includes('schemas/Card'));
    expect(cardConflict?.message).toMatch(/a\.yaml:\d+/);
    expect(cardConflict?.message).toMatch(/b\.yaml:\d+/);
    expect(cardConflict?.location.spec?.file).toMatch(/b\.yaml$/);
    expect(Object.keys(spec?.document.components?.schemas ?? {})).toEqual([
      'Account',
      'Card',
      'Money',
    ]);
    expect(JSON.stringify(spec?.bundledDocument.components)).toContain('"brand":{"type":"string"}');
  });

  it("keeps each later root's operations at its own file and line", async () => {
    const { spec } = await combine('a.yaml', 'b.yaml');
    expect(spec?.positions.positionOf('/paths/~1cards/get')).toMatchObject({ line: 18 });
    expect(spec?.positions.positionOf('/paths/~1cards/get')?.file).toMatch(/b\.yaml$/);
    expect(spec?.positions.positionOf('/paths/~1accounts/post')?.file).toMatch(/b\.yaml$/);
    expect(spec?.positions.positionOf('/paths/~1accounts/get')?.file).toMatch(/a\.yaml$/);
    expect(spec?.positions.positionOf('/components/schemas/Card/properties/brand')?.file).toMatch(
      /a\.yaml$/,
    );
  });

  it('shared.yaml referenced from both roots is one source file and one component', async () => {
    const { spec, diagnostics } = await combine('a.yaml', 'b.yaml');
    const sharedFiles = spec?.sourceFiles.filter((file) => file.path.endsWith('shared.yaml'));
    expect(sharedFiles).toHaveLength(1);
    expect(spec?.sourceFiles).toHaveLength(3);
    const money = Object.keys(spec?.document.components?.schemas ?? {}).filter(
      (name) => name === 'Money',
    );
    expect(money).toHaveLength(1);
    expect(diagnostics.some((diagnostic) => diagnostic.message.includes('Money'))).toBe(false);
    expect(spec?.positions.positionOf('/components/schemas/Money')?.file).toMatch(/shared\.yaml$/);
  });

  it('--spec a.yaml --spec b.yaml order decides path order; reversing it reverses the order', async () => {
    const forward = await combine('a.yaml', 'b.yaml');
    const reversed = await combine('b.yaml', 'a.yaml');
    expect(Object.keys(forward.spec?.document.paths ?? {})).toEqual([
      '/accounts',
      '/balances',
      '/cards',
      '/cards/{id}/limit',
    ]);
    expect(Object.keys(reversed.spec?.document.paths ?? {})).toEqual([
      '/accounts',
      '/cards',
      '/cards/{id}/limit',
      '/balances',
    ]);
    expect(forward.spec?.document.info.title).toBe('Accounts side');
    expect(reversed.spec?.document.info.title).toBe('Cards side');
  });
});
