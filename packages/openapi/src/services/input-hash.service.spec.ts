import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import type { ISpecSourceFile } from '../interfaces/i-spec-source-file.js';
import { createOpenapiModule } from '../openapi.module.js';
import { NodeRemoteDocumentFetcher } from './node.remote-document-fetcher.js';
import { InputHashService } from './input-hash.service.js';

describe('InputHashService', () => {
  const service = new InputHashService();

  it('md5Hex of a BOM-prefixed file equals md5 of its raw bytes', () => {
    const rawBytes = new Uint8Array([
      0xef,
      0xbb,
      0xbf,
      ...new TextEncoder().encode('openapi: 3.0.3\n'),
    ]);

    expect(service.md5Hex(rawBytes)).toBe(createHash('md5').update(rawBytes).digest('hex'));
    expect(service.md5Hex(rawBytes)).not.toBe(service.md5Hex(rawBytes.subarray(3)));
  });

  it('gives 32 lowercase hex characters', () => {
    expect(service.md5Hex(new Uint8Array())).toBe('d41d8cd98f00b204e9800998ecf8427e');
  });

  it('sha256Hex gives the SHA-256 of the raw bytes, as 64 lowercase hex characters', () => {
    expect(service.sha256Hex(new Uint8Array())).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('a single-file spec still hashes as md5 of its raw bytes', async () => {
    const { specLoaderService } = createOpenapiModule(
      createSourcePositionsModule().yamlSourceService,
      new NodeRemoteDocumentFetcher(null),
    );
    const path = fileURLToPath(
      new URL('../../../../test/fixtures/acme/m0/openapi.yml', import.meta.url),
    );
    const spec = await specLoaderService.load(
      {
        specPaths: [path],
        allowRemoteRefs: false,
        readPaths: [],
        transforms: [],
        configPositions: null,
      },
      new DiagnosticCollector(diagnosticCatalogue),
    );

    expect(spec?.sourceFiles).toHaveLength(1);
    expect(service.hashSpecSources(spec?.sourceFiles ?? [])).toBe(
      createHash('md5').update(readFileSync(path)).digest('hex'),
    );
  });

  it('several files hash each one as its byte length, a newline and its bytes, in load order', () => {
    const encoder = new TextEncoder();
    const files: ISpecSourceFile[] = [
      { path: 'root.yaml', rawBytes: encoder.encode('openapi: 3.0.3\n'), isRemote: false },
      { path: 'card.yaml', rawBytes: encoder.encode('Card: {}\n'), isRemote: false },
    ];
    const expected = createHash('md5')
      .update('15\nopenapi: 3.0.3\n')
      .update('9\nCard: {}\n')
      .digest('hex');

    expect(service.hashSpecSources(files)).toBe(expected);
    expect(service.hashSpecSources([...files].reverse())).not.toBe(expected);
  });
});
