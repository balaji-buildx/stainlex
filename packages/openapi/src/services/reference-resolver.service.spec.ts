import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import { createOpenapiModule } from '../openapi.module.js';

const { specLoaderService, referenceResolverService } = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
);

/**
 * Loads a fixture, failing the test if loading recorded anything.
 *
 * @param fileName - a file under `test/fixtures/openapi`.
 * @returns the loaded spec.
 */
function loadFixture(fileName: string): ISpecDocument {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const path = fileURLToPath(
    new URL(`../../../../test/fixtures/openapi/${fileName}`, import.meta.url),
  );
  const spec = specLoaderService.load(path, collector);
  expect(collector.list()).toEqual([]);
  if (spec === null) {
    throw new Error(`${fileName} did not load`);
  }
  return spec;
}

describe('ReferenceResolverService', () => {
  it('resolves an existing component schema', () => {
    const spec = loadFixture('accounts.yaml');
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const schema = referenceResolverService.resolve(
      spec,
      '#/components/schemas/Account',
      collector,
    );

    expect(schema).toMatchObject({ type: 'object', required: ['id'] });
    expect(collector.list()).toEqual([]);
  });

  it('a missing #/components/schemas/Nope raises OAS/ReferenceNotFound with its position', () => {
    const spec = loadFixture('dangling-reference.yaml');
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const schema = referenceResolverService.resolve(spec, '#/components/schemas/Nope', collector);

    expect(schema).toBeNull();
    const [diagnostic] = collector.list();
    expect(diagnostic?.code).toBe('OAS/ReferenceNotFound');
    expect(diagnostic?.severity).toBe('error');
    expect(diagnostic?.message).toContain('#/components/schemas/Nope');
    expect(diagnostic?.location.spec).toMatchObject({
      line: 15,
      column: 17,
      jsonPointer: '/paths/~1things/get/responses/200/content/application~1json/schema/$ref',
    });
  });

  it('a self-referencing schema resolves without recursion', () => {
    const spec = loadFixture('self-referencing.yaml');
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const node = referenceResolverService.resolve(spec, '#/components/schemas/Node', collector);

    expect(node?.properties?.next).toEqual({ $ref: '#/components/schemas/Node' });
    expect(collector.list()).toEqual([]);
  });

  it.each([
    ['a remote', 'https://example.com/schemas/thing.yaml#/Thing', 14],
    ['an external-file', './schemas/other.yaml#/Other', 23],
  ])(
    'reports %s reference as OAS/ReferenceNotFound and reads nothing',
    (_name, reference, line) => {
      const spec = loadFixture('remote-reference.yaml');
      const collector = new DiagnosticCollector(diagnosticCatalogue);

      expect(referenceResolverService.resolve(spec, reference, collector)).toBeNull();
      const [diagnostic] = collector.list();
      expect(diagnostic?.code).toBe('OAS/ReferenceNotFound');
      expect(diagnostic?.location.spec?.line).toBe(line);
    },
  );
});
