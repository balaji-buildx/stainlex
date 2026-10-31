import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue, type IDiagnostic } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import { createOpenapiModule } from '../openapi.module.js';

const { specLoaderService, referenceResolverService, inputHashService } = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
);
const multiFileDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/openapi/multi-file/', import.meta.url),
);

interface IBundleOutcome {
  spec: ISpecDocument | null;
  diagnostics: readonly IDiagnostic[];
}

/**
 * Loads a root spec under `test/fixtures/openapi/multi-file`.
 *
 * @param rootFile - the root's path below that directory.
 * @returns the spec and every diagnostic the load recorded.
 */
async function loadMultiFile(rootFile: string): Promise<IBundleOutcome> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = await specLoaderService.load(
    { specPaths: [`${multiFileDirectory}${rootFile}`], allowRemoteRefs: false },
    collector,
  );
  return { spec, diagnostics: collector.list() };
}

/**
 * @param path - an absolute path, either separator.
 * @returns the path below the multi-file fixture directory, POSIX-separated.
 */
function fixtureRelative(path: string | undefined): string {
  return relative(multiFileDirectory, path ?? '').replaceAll('\\', '/');
}

describe('SpecBundlerService', () => {
  it('f1-acceptance-2: root.yaml + schemas/card.yaml builds offline; a dangling ref on Card.properties.brand reports schemas/card.yaml and its line', async () => {
    const valid = await loadMultiFile('root.yaml');

    expect(valid.diagnostics).toEqual([]);
    expect(valid.spec?.document.components?.schemas?.Card).toMatchObject({
      type: 'object',
      properties: { brand: { $ref: '#/components/schemas/Brand' } },
    });
    expect(valid.spec?.document.components?.schemas?.Brand).toMatchObject({ type: 'string' });
    const brandLocation = valid.spec?.positions.positionOf(
      '/components/schemas/Card/properties/brand',
    );
    expect(fixtureRelative(brandLocation?.file)).toBe('schemas/card.yaml');
    expect(brandLocation).toMatchObject({ line: 8, column: 5 });

    const dangling = await loadMultiFile('dangling-root.yaml');

    expect(dangling.spec).not.toBeNull();
    expect(dangling.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      'OAS/ReferenceNotFound',
    ]);
    const danglingLocation = dangling.diagnostics[0]?.location.spec;
    expect(fixtureRelative(danglingLocation?.file)).toBe('schemas/dangling-card.yaml');
    expect(danglingLocation).toMatchObject({ line: 7, column: 7 });
    expect(dangling.diagnostics[0]?.message).toContain('#/Brand');
  });

  it('resolving a ref the bundler already reported adds no second finding', async () => {
    const { spec } = await loadMultiFile('dangling-root.yaml');
    if (spec === null) {
      throw new Error('dangling-root.yaml did not load');
    }
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const card = spec.document.components?.schemas?.Card;
    const brandReference = card?.properties?.brand;
    const reference =
      typeof brandReference === 'object' && typeof brandReference.$ref === 'string'
        ? brandReference.$ref
        : '';

    expect(reference).not.toBe('');
    expect(referenceResolverService.resolve(spec, reference, collector)).toBeNull();
    expect(collector.list()).toEqual([]);
  });

  it('places a schema, a parameter and a path item, and maps each back to its own file', async () => {
    const { spec } = await loadMultiFile('root.yaml');
    const bundled = spec?.bundledDocument;

    expect(spec?.document.paths?.['/cards']?.get?.responses?.['200']?.content).toMatchObject({
      'application/json': { schema: { items: { $ref: '#/components/schemas/Card' } } },
    });
    expect(spec?.document.components?.schemas?.Wallet).toMatchObject({
      properties: { primary: { $ref: '#/components/schemas/Card' } },
    });
    const getCard = spec?.document.paths?.['/cards/{card_id}']?.get;
    expect(getCard?.operationId).toBe('getCard');
    expect(getCard?.parameters).toEqual([{ $ref: '#/components/parameters/card-id' }]);
    expect(bundled?.components).toMatchObject({
      parameters: { 'card-id': { name: 'card_id', in: 'path' } },
    });
    const getCardLocation = spec?.positions.positionOf('/paths/~1cards~1{card_id}/get');
    expect(fixtureRelative(getCardLocation?.file)).toBe('paths/card-by-id.yaml');
    expect(getCardLocation).toMatchObject({ line: 1, column: 1, jsonPointer: '/get' });
    const rootLocation = spec?.positions.positionOf('/paths/~1cards/get');
    expect(fixtureRelative(rootLocation?.file)).toBe('root.yaml');
    expect(rootLocation?.line).toBe(7);
  });

  it('a ref to schemas/missing.yaml raises OAS/ReferenceNotFound at the $ref in root.yaml', async () => {
    const { spec, diagnostics } = await loadMultiFile('missing-file-root.yaml');

    expect(spec).not.toBeNull();
    expect(diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.severity])).toEqual([
      ['OAS/ReferenceNotFound', 'error'],
    ]);
    const location = diagnostics[0]?.location.spec;
    expect(fixtureRelative(location?.file)).toBe('missing-file-root.yaml');
    expect(location).toMatchObject({
      line: 14,
      column: 17,
      jsonPointer: '/paths/~1cards/get/responses/200/content/application~1json/schema/$ref',
    });
    expect(diagnostics[0]?.message).toContain('schemas/missing.yaml');
  });

  it('a.yaml → b.yaml → a.yaml bundles each file once and terminates', async () => {
    const { spec, diagnostics } = await loadMultiFile('cycle/root.yaml');

    expect(diagnostics).toEqual([]);
    expect(spec?.sourceFiles.map((file) => fixtureRelative(file.path))).toEqual([
      'cycle/root.yaml',
      'cycle/a.yaml',
      'cycle/b.yaml',
    ]);
    expect(spec?.document.components?.schemas).toEqual({
      A: { type: 'object', properties: { b: { $ref: '#/components/schemas/B' } } },
      B: { type: 'object', properties: { a: { $ref: '#/components/schemas/A' } } },
    });
  });

  it('./schemas/card.yaml and schemas/../schemas/card.yaml load one source file', async () => {
    const { spec } = await loadMultiFile('root.yaml');

    expect(spec?.sourceFiles.map((file) => fixtureRelative(file.path))).toEqual([
      'root.yaml',
      'schemas/card.yaml',
      'paths/card-by-id.yaml',
      'parameters/card-id.yaml',
    ]);
    expect(spec?.sourceFiles.every((file) => !file.isRemote)).toBe(true);
  });

  it('one component name with different content in two files is OAS/ConflictingComponent naming both', async () => {
    const { spec, diagnostics } = await loadMultiFile('conflict/root.yaml');

    expect(diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.severity])).toEqual([
      ['OAS/ConflictingComponent', 'error'],
    ]);
    expect(fixtureRelative(diagnostics[0]?.location.spec?.file)).toBe('conflict/root.yaml');
    expect(diagnostics[0]?.location.spec?.line).toBe(22);
    expect(diagnostics[0]?.message).toContain('one.yaml');
    expect(diagnostics[0]?.message).toContain('two.yaml');
    expect(spec?.document.components?.schemas).toEqual({ Item: { type: 'string' } });
  });

  it('f1-acceptance-5: two loads of the multi-file fixture give the same hash and the same path order', async () => {
    const first = (await loadMultiFile('root.yaml')).spec;
    const second = (await loadMultiFile('root.yaml')).spec;

    expect(first).not.toBeNull();
    expect(inputHashService.hashSpecSources(first?.sourceFiles ?? [])).toBe(
      inputHashService.hashSpecSources(second?.sourceFiles ?? []),
    );
    expect(inputHashService.hashSpecSources(first?.sourceFiles ?? [])).not.toBe(
      inputHashService.md5Hex(first?.sourceFiles[0]?.rawBytes ?? new Uint8Array()),
    );
    expect(Object.keys(first?.document.paths ?? {})).toEqual(['/cards', '/cards/{card_id}']);
    expect(Object.keys(second?.document.paths ?? {})).toEqual(
      Object.keys(first?.document.paths ?? {}),
    );
    expect(Object.keys(first?.bundledDocument.components ?? {})).toEqual(
      Object.keys(second?.bundledDocument.components ?? {}),
    );
  });

  it('a dangling #/components/schemas/Error in a file beside the root never resolves to the root’s own Error', async () => {
    const { spec, diagnostics } = await loadMultiFile('sibling-dangling-root.yaml');
    if (spec === null) {
      throw new Error('sibling-dangling-root.yaml did not load');
    }

    expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['OAS/ReferenceNotFound']);
    expect(fixtureRelative(diagnostics[0]?.location.spec?.file)).toBe('sibling-thing.yaml');
    expect(diagnostics[0]?.location.spec).toMatchObject({ line: 5, column: 7 });
    const thing = spec.bundledDocument.components;
    expect(thing).toMatchObject({
      schemas: {
        Error: { type: 'string' },
        Thing: {
          properties: { error: { $ref: 'sibling-thing.yaml#/components/schemas/Error' } },
        },
      },
    });
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    expect(
      referenceResolverService.resolve(
        spec,
        'sibling-thing.yaml#/components/schemas/Error',
        collector,
      ),
    ).toBeNull();
    expect(collector.list()).toEqual([]);
  });

  it('loads files in YAML source order, so a default response before 200 loads its file first and hashes first', async () => {
    const { spec, diagnostics } = await loadMultiFile('order/root.yaml');
    const files = ['order/root.yaml', 'order/problem.yaml', 'order/thing.yaml'];
    const expectedHash = createHash('md5');
    for (const file of files) {
      const bytes = readFileSync(`${multiFileDirectory}${file}`);
      expectedHash.update(`${bytes.byteLength}\n`).update(bytes);
    }

    expect(diagnostics).toEqual([]);
    expect(spec?.sourceFiles.map((file) => fixtureRelative(file.path))).toEqual(files);
    expect(inputHashService.hashSpecSources(spec?.sourceFiles ?? [])).toBe(
      expectedHash.digest('hex'),
    );
    expect(Object.keys(spec?.bundledDocument.components ?? {})).toEqual(['schemas']);
    expect(Object.keys(spec?.document.components?.schemas ?? {})).toEqual(['Problem', 'Thing']);
  });

  it('rewrites discriminator.mapping values that name another file like the $refs to the same components', async () => {
    const { spec, diagnostics } = await loadMultiFile('discriminator/root.yaml');
    const schema =
      spec?.bundledDocument.paths !== undefined ? JSON.stringify(spec.bundledDocument.paths) : '';

    expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['OAS/ReferenceNotFound']);
    expect(fixtureRelative(diagnostics[0]?.location.spec?.file)).toBe('discriminator/root.yaml');
    expect(diagnostics[0]?.location.spec).toMatchObject({ line: 22, column: 21 });
    expect(JSON.parse(schema)).toMatchObject({
      '/pets': {
        get: {
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: {
                    oneOf: [
                      { $ref: '#/components/schemas/Dog' },
                      { $ref: '#/components/schemas/cat' },
                    ],
                    discriminator: {
                      mapping: {
                        dog: '#/components/schemas/Dog',
                        cat: '#/components/schemas/cat',
                        bird: 'pets.yaml#/Bird',
                        fish: 'Fish',
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    expect(Object.keys(spec?.document.components?.schemas ?? {})).toEqual(['Dog', 'cat']);
  });
});
