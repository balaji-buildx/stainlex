import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import type { IBundleContext } from '../interfaces/i-bundle-context.js';
import type { IBundleRun } from '../interfaces/i-bundle-run.js';
import type { ILoadedSpecFile } from '../interfaces/i-loaded-spec-file.js';
import { NodeRemoteDocumentFetcher } from './node.remote-document-fetcher.js';
import { ReferenceBoundaryService } from './reference-boundary.service.js';
import { ReferenceTargetService } from './reference-target.service.js';
import { SpecDiagnosticService } from './spec-diagnostic.service.js';
import { SpecParserService } from './spec-parser.service.js';
import { SpecPointerService } from './spec-pointer.service.js';

const specPointerService = new SpecPointerService();
const specDiagnosticService = new SpecDiagnosticService();
const specParserService = new SpecParserService(
  createSourcePositionsModule().yamlSourceService,
  specPointerService,
  specDiagnosticService,
);
const referenceBoundaryService = new ReferenceBoundaryService();
const service = new ReferenceTargetService({
  specParserService,
  specPointerService,
  specDiagnosticService,
  remoteDocumentFetcher: new NodeRemoteDocumentFetcher(null),
  referenceBoundaryService,
});
const multiFileDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/openapi/multi-file/', import.meta.url),
);

/**
 * Reads and parses a fixture file as the bundler keeps it.
 *
 * @param fileName - the path below the multi-file fixture directory.
 * @param collector - receives the parser's findings.
 * @returns the loaded file.
 */
function loadFile(fileName: string, collector: DiagnosticCollector): ILoadedSpecFile {
  const path = `${multiFileDirectory}${fileName}`;
  const file = path.replaceAll('\\', '/');
  return service.toLoadedFile(path, specParserService.parse(file, readFileSync(path), collector));
}

/**
 * Starts a bundle of `root.yaml`.
 *
 * @returns the bundle's state.
 */
function startRun(): IBundleRun {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const rootFile = loadFile('root.yaml', collector);
  return {
    collector,
    rootFile,
    referenceBoundary: referenceBoundaryService.findBoundary(rootFile.path),
    loadScope: { allowRemoteRefs: false, fetchesByUrl: new Map(), readPaths: [] },
    filesByKey: new Map([[rootFile.key, rootFile]]),
    sourceFiles: [],
    positionsByFile: new Map(),
    assignedReferences: new Map(),
    expandingReferences: new Map(),
    placedComponents: new Map(),
  };
}

/**
 * @param file - the file the `$ref` sits in.
 * @param sourceSegments - the `$ref` object's pointer in that file.
 * @returns the context of that `$ref`.
 */
function contextIn(file: ILoadedSpecFile, sourceSegments: readonly string[]): IBundleContext {
  return { file, sourceSegments, outputSegments: [], origins: [] };
}

describe('ReferenceTargetService', () => {
  it('leaves a dangling bare fragment pointing at the file that holds it, relative to the root', () => {
    const run = startRun();
    const card = loadFile('schemas/card.yaml', run.collector);

    expect(service.toUnresolvedReference('#/Nope', contextIn(card, ['Card']), run)).toBe(
      'schemas/card.yaml#/Nope',
    );
    expect(service.toUnresolvedReference('#/Nope', contextIn(run.rootFile, []), run)).toBe(
      'root.yaml#/Nope',
    );
    expect(service.toUnresolvedReference('./missing.yaml', contextIn(card, ['Card']), run)).toBe(
      'schemas/missing.yaml',
    );
  });

  it('reads a file reached by two spellings once', async () => {
    const run = startRun();
    const context = contextIn(run.rootFile, []);

    const first = await service.resolveTarget('./schemas/card.yaml#/Card', context, run);
    const second = await service.resolveTarget('schemas/../schemas/card.yaml#/Brand', context, run);

    expect(first?.file).toBe(second?.file);
    expect(first?.node).toMatchObject({ type: 'object' });
    expect(second?.node).toMatchObject({ type: 'string' });
    expect(run.sourceFiles).toHaveLength(1);
    expect(run.collector.list()).toEqual([]);
  });

  it('reports a missing file and a missing node at the referring $ref, and returns null', async () => {
    const run = startRun();
    const context = contextIn(run.rootFile, ['paths', '/cards', 'get']);

    expect(await service.resolveTarget('./schemas/missing.yaml', context, run)).toBeNull();
    expect(await service.resolveTarget('./schemas/card.yaml#/Nope', context, run)).toBeNull();
    expect(run.collector.list().map((diagnostic) => diagnostic.code)).toEqual([
      'OAS/ReferenceNotFound',
      'OAS/ReferenceNotFound',
    ]);
    expect(run.collector.list()[0]?.location.spec?.line).toBe(7);
  });
});
