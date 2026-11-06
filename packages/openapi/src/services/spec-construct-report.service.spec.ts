import { fileURLToPath } from 'node:url';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { createOpenapiModule } from '../openapi.module.js';
import { NodeRemoteDocumentFetcher } from './node.remote-document-fetcher.js';

const { specLoaderService } = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
  new NodeRemoteDocumentFetcher(null),
);

/**
 * @param relativePath - a file under `test/fixtures/openapi`.
 * @returns the diagnostics loading it recorded.
 */
async function loadDiagnostics(relativePath: string): Promise<readonly IDiagnostic[]> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const path = fileURLToPath(
    new URL(`../../../../test/fixtures/openapi/${relativePath}`, import.meta.url),
  );
  await specLoaderService.load(
    {
      specPaths: [path],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  return collector.list();
}

describe('SpecConstructReportService', () => {
  it('additionalProperties: {} raises Unsupported/EmptyAdditionalProperties at its line; true raises nothing', async () => {
    const diagnostics = await loadDiagnostics('unsupported-constructs.yaml');
    const empty = diagnostics.filter(
      ({ code }) => code === 'Unsupported/EmptyAdditionalProperties',
    );

    expect(empty.map(({ location }) => location.spec)).toEqual([
      expect.objectContaining({
        line: 14,
        jsonPointer: '/paths/~1things/get/parameters/0/schema/additionalProperties',
      }),
      expect.objectContaining({
        line: 31,
        jsonPointer: '/components/schemas/Thing/properties/open/additionalProperties',
      }),
      expect.objectContaining({
        line: 51,
        jsonPointer: '/components/parameters/Filter/schema/additionalProperties',
      }),
      expect.objectContaining({
        line: 67,
        jsonPointer:
          '/components/responses/Problem/content/application~1json/schema/additionalProperties',
      }),
    ]);
    expect(empty.every(({ severity }) => severity === DiagnosticSeverity.warning)).toBe(true);
  });

  it('a not other than {required: [...]} or an anyOf of such sets raises Unsupported/NotKeyword at it; the modelled forms raise nothing (T6)', async () => {
    const diagnostics = await loadDiagnostics('not-keyword.yaml');

    expect(
      diagnostics.map(({ code, severity, location }) => [
        code,
        severity,
        location.spec?.jsonPointer,
      ]),
    ).toEqual([
      ['Unsupported/NotKeyword', DiagnosticSeverity.warning, '/components/schemas/Colour/not'],
      ['Unsupported/NotKeyword', DiagnosticSeverity.warning, '/components/schemas/Mixed/not'],
      [
        'Unsupported/NotKeyword',
        DiagnosticSeverity.warning,
        '/components/schemas/UnmodelledAlternatives/not',
      ],
    ]);
  });

  it('reports each schema node once and does not follow a $ref cycle', async () => {
    const diagnostics = await loadDiagnostics('unsupported-constructs.yaml');

    expect(diagnostics).toHaveLength(6);
    expect(
      diagnostics
        .filter(({ code }) => code === 'Unsupported/PropertyNames')
        .map(({ location }) => location.spec),
    ).toEqual([
      expect.objectContaining({
        line: 41,
        jsonPointer: '/components/schemas/Thing/properties/keyed/propertyNames',
      }),
      expect.objectContaining({
        line: 58,
        jsonPointer:
          '/components/requestBodies/Body/content/application~1json/schema/propertyNames',
      }),
    ]);
  });

  it('propertyNames inside an inline response schema in schemas/card.yaml reports that file', async () => {
    const diagnostics = await loadDiagnostics('unsupported-constructs-multi-file/root.yaml');
    const [finding, ...others] = diagnostics.filter(
      ({ code }) => code === 'Unsupported/PropertyNames',
    );

    expect(others).toEqual([]);
    expect(finding?.location.spec?.file).toMatch(
      /unsupported-constructs-multi-file\/schemas\/card\.yaml$/,
    );
    expect(finding?.location.spec).toMatchObject({
      line: 10,
      jsonPointer: '/get/responses/200/content/application~1json/schema/propertyNames',
    });
  });
});
