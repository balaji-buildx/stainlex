import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import type { IResponseResolutionOutcome } from '../interfaces/i-response-resolution-outcome.js';
import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import { createOpenapiModule } from '../openapi.module.js';
import { NodeRemoteDocumentFetcher } from './node.remote-document-fetcher.js';

const { specLoaderService, referenceResolverService } = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
  new NodeRemoteDocumentFetcher(null),
);

/**
 * Loads a fixture, failing the test if loading recorded anything but the expected codes.
 *
 * @param fileName - a file under `test/fixtures/openapi`.
 * @param expectedCodes - the codes loading itself must record, in order.
 * @returns the loaded spec.
 */
async function loadFixture(
  fileName: string,
  expectedCodes: readonly string[] = [],
): Promise<ISpecDocument> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const path = fileURLToPath(
    new URL(`../../../../test/fixtures/openapi/${fileName}`, import.meta.url),
  );
  const spec = await specLoaderService.load(
    {
      specPaths: [path],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  expect(collector.list().map((diagnostic) => diagnostic.code)).toEqual(expectedCodes);
  if (spec === null) {
    throw new Error(`${fileName} did not load`);
  }
  return spec;
}

describe('ReferenceResolverService', () => {
  it('resolves an existing component schema', async () => {
    const spec = await loadFixture('accounts.yaml');
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const schema = referenceResolverService.resolve(
      spec,
      '#/components/schemas/Account',
      collector,
    );

    expect(schema).toMatchObject({ type: 'object', required: ['id'] });
    expect(collector.list()).toEqual([]);
  });

  it('a missing #/components/schemas/Nope raises OAS/ReferenceNotFound with its position', async () => {
    const spec = await loadFixture('dangling-reference.yaml');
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

  it('a self-referencing schema resolves without recursion', async () => {
    const spec = await loadFixture('self-referencing.yaml');
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const node = referenceResolverService.resolve(spec, '#/components/schemas/Node', collector);

    expect(node?.properties?.next).toEqual({ $ref: '#/components/schemas/Node' });
    expect(collector.list()).toEqual([]);
  });

  it('leaves a remote reference to the load that reported it as Schema/ExternalReference', async () => {
    const spec = await loadFixture('remote-reference.yaml', [
      'Schema/ExternalReference',
      'OAS/ReferenceNotFound',
    ]);
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    expect(
      referenceResolverService.resolve(
        spec,
        'https://example.com/schemas/thing.yaml#/Thing',
        collector,
      ),
    ).toBeNull();
    expect(collector.list()).toEqual([]);
  });

  it('leaves a missing external file to the load that reported it, at its $ref', async () => {
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const path = fileURLToPath(
      new URL('../../../../test/fixtures/openapi/remote-reference.yaml', import.meta.url),
    );
    const spec = await specLoaderService.load(
      {
        specPaths: [path],
        allowRemoteRefs: false,
        readPaths: [],
        transforms: [],
        configPositions: null,
      },
      collector,
    );
    const [remoteDiagnostic, loadDiagnostic] = collector.list();

    expect(remoteDiagnostic?.code).toBe('Schema/ExternalReference');
    expect(remoteDiagnostic?.location.spec?.line).toBe(14);
    expect(loadDiagnostic?.code).toBe('OAS/ReferenceNotFound');
    expect(loadDiagnostic?.location.spec?.line).toBe(23);
    const resolveCollector = new DiagnosticCollector(diagnosticCatalogue);
    const others = spec?.document.paths?.['/others']?.get?.responses?.['200']?.content;
    const reference = others?.['application/json']?.schema;
    const value = typeof reference === 'object' ? (reference.$ref ?? '') : '';
    expect(value).toBe('schemas/other.yaml#/Other');
    expect(
      spec === null ? null : referenceResolverService.resolve(spec, value, resolveCollector),
    ).toBeNull();
    expect(resolveCollector.list()).toEqual([]);
  });
});

describe('ReferenceResolverService.resolveResponse: the response-kind heuristic (F6, task 41)', () => {
  /*
   * Source (UNCONFIRMED: the OpenAPI 3.1 Response Object, not in the wiki's sources, so not
   * traceable to wiki/03-stainless-reference or wiki/99-method/raw): a Response Object has
   * `description`, `headers`, `content` and `links`, and none of the keys a Schema Object uses for
   * structure (`type`, `properties`, `items`, `allOf`, `oneOf`, `anyOf`). The guard accepts a node
   * with `content` or `description` and none of those schema keys.
   *
   * The `DescribedEnum` test pins the known false positive of pending-work.md:170 (a schema holding
   * only `description` with `enum`, `format`, `additionalProperties` or `not` passes as a response).
   * It must flip if the heuristic is tightened.
   */
  function resolveResponseAt(spec: ISpecDocument, reference: string): IResponseResolutionOutcome {
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const response = referenceResolverService.resolveResponse(spec, reference, collector);
    return { resolved: response !== null, codes: collector.list().map(({ code }) => code) };
  }

  it('follows a Response Object with content, and one that is only a description', async () => {
    const spec = await loadFixture('response-kind-guard.yaml');

    expect(resolveResponseAt(spec, '#/components/responses/Ok')).toEqual({
      resolved: true,
      codes: [],
    });
    expect(resolveResponseAt(spec, '#/components/responses/NoContent')).toEqual({
      resolved: true,
      codes: [],
    });
  });

  it('refuses a schema that carries a structural key, though it has a description', async () => {
    const spec = await loadFixture('response-kind-guard.yaml');

    expect(resolveResponseAt(spec, '#/components/schemas/Typed')).toEqual({
      resolved: false,
      codes: ['OAS/ReferenceNotFound'],
    });
  });

  it('accepts a schema whose only keys are a description and enum: a known limit of the heuristic, indistinguishable from a response by shape', async () => {
    const spec = await loadFixture('response-kind-guard.yaml');

    expect(resolveResponseAt(spec, '#/components/schemas/DescribedEnum')).toEqual({
      resolved: true,
      codes: [],
    });
  });
});
