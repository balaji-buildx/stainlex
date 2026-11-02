import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue, type IDiagnostic } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import type { IBundledSpec } from '../interfaces/i-bundled-spec.js';
import type { IPointerPositionIndex } from '../interfaces/i-pointer-position-index.js';
import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import { createOpenapiModule } from '../openapi.module.js';
import { ComponentPlacementService } from './component-placement.service.js';
import { NodeRemoteDocumentFetcher } from './node.remote-document-fetcher.js';
import { OriginMappedPositionIndexService } from './origin-mapped-position-index.service.js';
import { ReferenceBoundaryService } from './reference-boundary.service.js';
import { ReferenceTargetService } from './reference-target.service.js';
import { SpecCombinerService } from './spec-combiner.service.js';
import { SpecDiagnosticService } from './spec-diagnostic.service.js';
import { SpecParserService } from './spec-parser.service.js';
import { SpecPointerService } from './spec-pointer.service.js';
import { SpecTopLevelMergeService } from './spec-top-level-merge.service.js';

const { yamlSourceService } = createSourcePositionsModule();
const { specLoaderService } = createOpenapiModule(
  yamlSourceService,
  new NodeRemoteDocumentFetcher(null),
);
const specPointerService = new SpecPointerService();
const specDiagnosticService = new SpecDiagnosticService();
const componentPlacementService = new ComponentPlacementService(
  specPointerService,
  specDiagnosticService,
);
const referenceTargetService = new ReferenceTargetService({
  specParserService: new SpecParserService(
    yamlSourceService,
    specPointerService,
    specDiagnosticService,
  ),
  specPointerService,
  specDiagnosticService,
  remoteDocumentFetcher: new NodeRemoteDocumentFetcher(null),
  referenceBoundaryService: new ReferenceBoundaryService(),
});
const combiner = new SpecCombinerService({
  specPointerService,
  specDiagnosticService,
  componentPlacementService,
  specTopLevelMergeService: new SpecTopLevelMergeService(
    specPointerService,
    specDiagnosticService,
    componentPlacementService,
    referenceTargetService,
  ),
  referenceTargetService,
  originMappedPositionIndexService: new OriginMappedPositionIndexService(),
});

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-spec-combiner-'));

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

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
 * Writes a root spec to the temporary directory.
 *
 * @param fileName - the file to create.
 * @param lines - its lines.
 * @returns its path.
 */
function writeRoot(fileName: string, lines: readonly string[]): string {
  const path = join(temporaryDirectory, fileName);
  writeFileSync(path, `${lines.join('\n')}\n`);
  return path;
}

/**
 * Loads root specs together, in the order given.
 */
async function combinePaths(paths: readonly string[]): Promise<ICombineOutcome> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = await specLoaderService.load(
    {
      specPaths: paths,
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  return { spec, diagnostics: collector.list() };
}

/**
 * Loads the named multi-root fixtures together, in the order given.
 */
function combine(...fileNames: string[]): Promise<ICombineOutcome> {
  return combinePaths(fileNames.map(rootPath));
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

  it('a later root of another OpenAPI version is OAS/ConflictingComponent at its openapi key', async () => {
    const first = writeRoot('v30.yaml', [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'paths: {}',
    ]);
    const second = writeRoot('v31.yaml', [
      'openapi: 3.1.0',
      'info: {title: B, version: "1"}',
      'paths: {}',
    ]);
    const { spec, diagnostics } = await combinePaths([first, second]);
    const conflicts = withCode(diagnostics, 'OAS/ConflictingComponent');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.message).toContain("'openapi'");
    expect(conflicts[0]?.location.spec?.file).toMatch(/v31\.yaml$/);
    expect(spec?.openapiVersion).toBe('3.0');
  });

  it('a path only a later root has keeps its whole path item, path-level keys included', async () => {
    const first = writeRoot('keep-a.yaml', [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'paths:',
      '  /a:',
      '    get: {responses: {"200": {description: ok}}}',
    ]);
    const second = writeRoot('keep-b.yaml', [
      'openapi: 3.0.3',
      'info: {title: B, version: "1"}',
      'paths:',
      '  /b:',
      '    summary: The b',
      '    x-owner: team-b',
      '    parameters:',
      '      - {name: q, in: query, schema: {type: string}}',
      '    get: {responses: {"200": {description: ok}}}',
    ]);
    const { spec, diagnostics } = await combinePaths([first, second]);
    expect(diagnostics).toEqual([]);
    expect(spec?.bundledDocument).toMatchObject({
      paths: { '/b': { summary: 'The b', 'x-owner': 'team-b', parameters: [{ name: 'q' }] } },
    });
    expect(spec?.positions.positionOf('/paths/~1b/summary')?.file).toMatch(/keep-b\.yaml$/);
  });

  it('on a path both roots have, equal path-level keys merge once and differing ones conflict', async () => {
    const first = writeRoot('item-a.yaml', [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'paths:',
      '  /x:',
      '    summary: One',
      '    description: Same',
      '    get: {responses: {"200": {description: ok}}}',
    ]);
    const second = writeRoot('item-b.yaml', [
      'openapi: 3.0.3',
      'info: {title: B, version: "1"}',
      'paths:',
      '  /x:',
      '    summary: Two',
      '    description: Same',
      '    x-extra: added',
      '    post: {responses: {"201": {description: made}}}',
    ]);
    const { spec, diagnostics } = await combinePaths([first, second]);
    const conflicts = withCode(diagnostics, 'OAS/ConflictingComponent');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.message).toContain("'summary'");
    expect(conflicts[0]?.location.spec?.file).toMatch(/item-b\.yaml$/);
    expect(withCode(diagnostics, 'OAS/DuplicateOperation')).toHaveLength(0);
    expect(spec?.bundledDocument).toMatchObject({
      paths: { '/x': { summary: 'One', description: 'Same', 'x-extra': 'added' } },
    });
    expect(Object.keys(spec?.document.paths?.['/x'] ?? {})).toEqual(
      expect.arrayContaining(['get', 'post']),
    );
    expect(spec?.positions.positionOf('/paths/~1x/x-extra')?.file).toMatch(/item-b\.yaml$/);
  });

  it('tags merge by name in root order: equal once, same name with other content conflicts', async () => {
    const first = writeRoot('tags-a.yaml', [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'paths: {}',
      'tags:',
      '  - {name: accounts, description: Accounts}',
      '  - {name: cards}',
    ]);
    const second = writeRoot('tags-b.yaml', [
      'openapi: 3.0.3',
      'info: {title: B, version: "1"}',
      'paths: {}',
      'tags:',
      '  - {name: cards}',
      '  - {name: limits}',
      '  - {name: accounts, description: Other}',
    ]);
    const { spec, diagnostics } = await combinePaths([first, second]);
    const conflicts = withCode(diagnostics, 'OAS/ConflictingComponent');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.location.spec?.file).toMatch(/tags-b\.yaml$/);
    expect(spec?.bundledDocument.tags).toEqual([
      { name: 'accounts', description: 'Accounts' },
      { name: 'cards' },
      { name: 'limits' },
    ]);
    expect(spec?.positions.positionOf('/tags/2')?.file).toMatch(/tags-b\.yaml$/);
    expect(spec?.positions.positionOf('/tags/0')?.file).toMatch(/tags-a\.yaml$/);
  });

  it('webhooks merge like paths: the same name and method in two roots is OAS/DuplicateOperation', async () => {
    const first = writeRoot('hooks-a.yaml', [
      'openapi: 3.1.0',
      'info: {title: A, version: "1"}',
      'webhooks:',
      '  newPet:',
      '    post: {responses: {"200": {description: ok}}}',
    ]);
    const second = writeRoot('hooks-b.yaml', [
      'openapi: 3.1.0',
      'info: {title: B, version: "1"}',
      'webhooks:',
      '  newPet:',
      '    post: {responses: {"200": {description: again}}}',
      '  oldPet:',
      '    post: {responses: {"200": {description: ok}}}',
    ]);
    const { spec, diagnostics } = await combinePaths([first, second]);
    const duplicates = withCode(diagnostics, 'OAS/DuplicateOperation');
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]?.message).toContain('post newPet');
    expect(spec?.bundledDocument).toMatchObject({ webhooks: { newPet: {}, oldPet: {} } });
    expect(spec?.positions.positionOf('/webhooks/oldPet')?.file).toMatch(/hooks-b\.yaml$/);
  });

  it('top-level x- keys: new ones are kept, equal ones merge once, differing ones conflict', async () => {
    const first = writeRoot('ext-a.yaml', [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'paths: {}',
      'x-same: 1',
      'x-differs: one',
    ]);
    const second = writeRoot('ext-b.yaml', [
      'openapi: 3.0.3',
      'info: {title: B, version: "1"}',
      'paths: {}',
      'x-same: 1',
      'x-differs: two',
      'x-new: kept',
    ]);
    const { spec, diagnostics } = await combinePaths([first, second]);
    const conflicts = withCode(diagnostics, 'OAS/ConflictingComponent');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.message).toContain("'x-differs'");
    expect(spec?.bundledDocument).toMatchObject({
      'x-same': 1,
      'x-differs': 'one',
      'x-new': 'kept',
    });
    expect(spec?.positions.positionOf('/x-new')?.file).toMatch(/ext-b\.yaml$/);
  });

  it('a later root whose servers differ from the first is one OAS/ConflictingComponent at its servers key', async () => {
    const first = writeRoot('srv-a.yaml', [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'servers: [{url: "https://a.example.com"}]',
      'paths: {}',
    ]);
    const second = writeRoot('srv-b.yaml', [
      'openapi: 3.0.3',
      'info: {title: B, version: "1"}',
      'servers: [{url: "https://b.example.com"}]',
      'paths: {}',
    ]);
    const { spec, diagnostics } = await combinePaths([first, second]);
    const conflicts = withCode(diagnostics, 'OAS/ConflictingComponent');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.message).toContain("'servers'");
    expect(conflicts[0]?.location.spec).toMatchObject({ jsonPointer: '/servers' });
    expect(conflicts[0]?.location.spec?.file).toMatch(/srv-b\.yaml$/);
    expect(spec?.bundledDocument.servers).toEqual([{ url: 'https://a.example.com' }]);
  });

  it('a later root that sets security while the first sets none is one conflict', async () => {
    const first = writeRoot('sec-a.yaml', [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'paths: {}',
    ]);
    const second = writeRoot('sec-b.yaml', [
      'openapi: 3.0.3',
      'info: {title: B, version: "1"}',
      'security: [{apiKey: []}]',
      'paths: {}',
    ]);
    const { diagnostics } = await combinePaths([first, second]);
    const conflicts = withCode(diagnostics, 'OAS/ConflictingComponent');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.message).toContain("'security'");
    expect(conflicts[0]?.location.spec?.file).toMatch(/sec-b\.yaml$/);
  });

  it('a later root without servers or security raises nothing', async () => {
    const first = writeRoot('none-a.yaml', [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'servers: [{url: "https://a.example.com"}]',
      'security: [{apiKey: []}]',
      'paths: {}',
    ]);
    const second = writeRoot('none-b.yaml', [
      'openapi: 3.0.3',
      'info: {title: B, version: "1"}',
      'paths: {}',
    ]);
    const { diagnostics } = await combinePaths([first, second]);
    expect(withCode(diagnostics, 'OAS/ConflictingComponent')).toHaveLength(0);
  });

  it('two duplicate operations across roots are two OAS/DuplicateOperation diagnostics', async () => {
    const lines = [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'paths:',
      '  /x:',
      '    get: {responses: {"200": {description: ok}}}',
      '  /y:',
      '    get: {responses: {"200": {description: ok}}}',
    ];
    const first = writeRoot('dups-a.yaml', lines);
    const second = writeRoot('dups-b.yaml', lines);
    const { diagnostics } = await combinePaths([first, second]);
    const duplicates = withCode(diagnostics, 'OAS/DuplicateOperation');
    expect(duplicates).toHaveLength(2);
    expect(duplicates.map((duplicate) => duplicate.message)).toEqual([
      expect.stringContaining('get /x'),
      expect.stringContaining('get /y'),
    ]);
  });

  it('a path item that is not a mapping in the first root is a conflict, not dropped, when a later root differs', async () => {
    const first = writeRoot('null-a.yaml', [
      'openapi: 3.0.3',
      'info: {title: A, version: "1"}',
      'paths:',
      '  /x: ~',
    ]);
    const second = writeRoot('null-b.yaml', [
      'openapi: 3.0.3',
      'info: {title: B, version: "1"}',
      'paths:',
      '  /x:',
      '    get: {responses: {"200": {description: ok}}}',
    ]);
    const { diagnostics } = await combinePaths([first, second]);
    const conflicts = withCode(diagnostics, 'OAS/ConflictingComponent');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.message).toContain("paths entry '/x'");
    expect(conflicts[0]?.location.spec?.file).toMatch(/null-b\.yaml$/);
  });

  it('one file reached under two spellings is one entry in positionsByFile, named by one spelling in every origin', () => {
    const directory = join(temporaryDirectory, 'spellings');
    mkdirSync(join(directory, 'sub'), { recursive: true });
    const sharedPath = join(directory, 'shared.yaml');
    writeFileSync(sharedPath, 'type: object\n');
    const firstSpelling = sharedPath.split(sep).join('/');
    const secondSpelling = `${firstSpelling.slice(0, -'shared.yaml'.length)}sub/../shared.yaml`;
    const positions: IPointerPositionIndex = { positionOf: () => null, configOriginOf: () => null };
    const rootReading = (file: string, path: string): IBundledSpec => ({
      data: {
        openapi: '3.0.3',
        info: { title: 't', version: '1' },
        paths: { [path]: { get: { responses: {} } } },
      },
      origins: [{ pointerPrefix: '', file, sourcePointer: '' }],
      sourceFiles: [{ path: file, rawBytes: new Uint8Array(), isRemote: false }],
      positionsByFile: new Map([[file, positions]]),
    });

    const combined = combiner.combine(
      [rootReading(firstSpelling, '/p'), rootReading(secondSpelling, '/q')],
      new DiagnosticCollector(diagnosticCatalogue),
    );

    expect([...combined.positionsByFile.keys()]).toEqual([firstSpelling]);
    expect(combined.sourceFiles).toHaveLength(1);
    expect(combined.origins.every((origin) => origin.file === firstSpelling)).toBe(true);
    expect(combined.origins.map((origin) => origin.pointerPrefix)).toContain('/paths/~1q');
  });
});
