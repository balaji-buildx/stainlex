import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  PipelineStoppedException,
} from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import { createConfigModule } from '../config.module.js';
import { ConfigFileNotFoundException } from '../exceptions/config-file-not-found.exception.js';
import type { IConfigDocument } from '../interfaces/i-config-document.js';

const loader = createConfigModule(
  createSourcePositionsModule().yamlSourceService,
).configLoaderService;
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-config-loader-'));
const source = [
  'organization:',
  '  name: acme',
  'pagination:',
  '  - name: page',
  'openapi:',
  '  code_samples:',
  '    bump.sh: true',
  '',
].join('\n');

/**
 * Writes bytes to a new file in the temporary directory and loads it.
 *
 * @param fileName - the file to create.
 * @param bytes - its exact contents. Built here rather than committed, because `.gitattributes`
 *   would normalise a committed CRLF fixture to LF and the CRLF test would prove nothing.
 * @returns the loaded document.
 */
function loadBytes(fileName: string, bytes: Uint8Array): IConfigDocument {
  const path = join(temporaryDirectory, fileName);
  writeFileSync(path, bytes);
  return loader.load(path, new DiagnosticCollector(diagnosticCatalogue));
}

/** Lists every key path with its line and column, leaving out the file name. */
function summarisePositions(document: IConfigDocument): Array<Array<string | number | undefined>> {
  return document.positions.keyPaths().map((keyPath) => {
    const location = document.positions.positionOf(keyPath);
    return [keyPath, location?.line, location?.column];
  });
}

/** Runs a call that must throw, and returns what it threw. */
function captureError(call: () => void): Error {
  try {
    call();
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
  }
  throw new Error('Expected the call to throw an Error.');
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true });
});

describe('ConfigLoaderService', () => {
  it('lists key paths in source order, with sequence indices and quoted dotted names', () => {
    const document = loadBytes('order.yml', new TextEncoder().encode(source));

    expect(summarisePositions(document)).toEqual([
      ['organization', 1, 1],
      ['organization.name', 2, 3],
      ['pagination', 3, 1],
      ['pagination[0]', 4, 5],
      ['pagination[0].name', 4, 5],
      ['openapi', 5, 1],
      ['openapi.code_samples', 6, 3],
      ['openapi.code_samples["bump.sh"]', 7, 5],
    ]);
    expect(document.positions.positionOf('organization.name')).toEqual({
      file: join(temporaryDirectory, 'order.yml'),
      line: 2,
      column: 3,
      keyPath: 'organization.name',
    });
    expect(document.positions.positionOf('nowhere')).toBeNull();
  });

  it('reports identical positions for CRLF input', () => {
    const lineFeed = loadBytes('lf.yml', new TextEncoder().encode(source));
    const carriageReturnLineFeed = loadBytes(
      'crlf.yml',
      new TextEncoder().encode(source.replaceAll('\n', '\r\n')),
    );

    expect(summarisePositions(carriageReturnLineFeed)).toEqual(summarisePositions(lineFeed));
    expect(carriageReturnLineFeed.data).toEqual(lineFeed.data);
  });

  it('keeps the raw bytes as read, BOM included', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(source)]);

    const document = loadBytes('bom.yml', bytes);

    expect(new Uint8Array(document.rawBytes)).toEqual(bytes);
    expect(document.positions.positionOf('organization')?.column).toBe(1);
  });

  it('records a repeated key at its second occurrence', () => {
    const document = loadBytes(
      'duplicate.yml',
      new TextEncoder().encode('organization:\n  name: a\n  name: b\n'),
    );

    expect(document.duplicateKeys).toEqual([
      {
        file: join(temporaryDirectory, 'duplicate.yml'),
        line: 3,
        column: 3,
        keyPath: 'organization.name',
      },
    ]);
  });

  it('reads a JSON config to the same data as its YAML twin, with each key located (F2: YAML and JSON are both accepted)', () => {
    const yaml = loadBytes('twin.yml', new TextEncoder().encode(source));
    const json = loadBytes(
      'twin.json',
      new TextEncoder().encode(`${JSON.stringify(yaml.data, null, 2)}\n`),
    );

    expect(json.data).toEqual(yaml.data);
    expect(json.positions.keyPaths()).toEqual(yaml.positions.keyPaths());
    expect(json.positions.positionOf('organization.name')?.line).toBe(3);
  });

  it('an unclosed YAML flow map in stainless.yml raises UserGeneratedFatalError at its line, never an exception', () => {
    const path = join(temporaryDirectory, 'broken.yml');
    writeFileSync(path, 'organization: {name: acme\nname: x\n');
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const raised = captureError(() => loader.load(path, collector));

    expect(raised).toBeInstanceOf(PipelineStoppedException);
    expect(collector.list()).toHaveLength(1);
    const [fatal] = collector.list();
    expect(fatal).toMatchObject({
      code: 'UserGeneratedFatalError',
      severity: DiagnosticSeverity.fatal,
      location: {
        spec: null,
        config: { file: path, line: 2, column: 1, keyPath: '' },
        surface: null,
      },
    });
    if (raised instanceof PipelineStoppedException) {
      expect(raised.diagnostic).toBe(fatal);
      expect(raised.exitCode).toBe(1);
    }
  });

  it('an alias bomb in stainless.yml raises UserGeneratedFatalError at its first alias, never an exception', () => {
    const path = join(temporaryDirectory, 'alias-bomb.yml');
    const aliasBomb = readFileSync(
      new URL('../../../../test/fixtures/yaml/alias-bomb.yaml', import.meta.url),
    );
    writeFileSync(path, aliasBomb);
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const raised = captureError(() => loader.load(path, collector));

    expect(raised).toBeInstanceOf(PipelineStoppedException);
    expect(collector.list()).toEqual([
      expect.objectContaining({
        code: 'UserGeneratedFatalError',
        location: {
          spec: null,
          config: { file: path, line: 5, column: 10, keyPath: '' },
          surface: null,
        },
      }),
    ]);
    expect(collector.list()[0]?.message).toContain('Excessive alias count');
  });

  it('throws ConfigFileNotFoundException (exit 2), not an internal fault, for a directory', () => {
    const raised = captureError(() =>
      loader.load(temporaryDirectory, new DiagnosticCollector(diagnosticCatalogue)),
    );

    expect(raised).toBeInstanceOf(ConfigFileNotFoundException);
    expect(raised).toMatchObject({ exitCode: 2 });
    expect(raised.message).toMatch(/that can be read \(EISDIR/);
  });

  it('throws ConfigFileNotFoundException for a missing file', () => {
    expect(() =>
      loader.load(
        join(temporaryDirectory, 'missing.yml'),
        new DiagnosticCollector(diagnosticCatalogue),
      ),
    ).toThrow(ConfigFileNotFoundException);
  });
});
