import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  type IDiagnostic,
  PipelineStoppedException,
} from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import { createOpenapiModule } from '../openapi.module.js';

const { specLoaderService, inputHashService } = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-spec-loader-'));

interface ILoadOutcome {
  spec: ISpecDocument | null;
  diagnostics: readonly IDiagnostic[];
  stopped: PipelineStoppedException | null;
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * @param fileName - a file under `test/fixtures/openapi`.
 * @returns its absolute path.
 */
function fixturePath(fileName: string): string {
  return fileURLToPath(new URL(`../../../../test/fixtures/openapi/${fileName}`, import.meta.url));
}

/**
 * Writes bytes to a new file in the temporary directory, because `.gitattributes` would
 * normalise a committed BOM or CRLF fixture and the test would prove nothing.
 *
 * @param fileName - the file to create.
 * @param text - its exact contents.
 * @returns its path.
 */
function writeText(fileName: string, text: string): string {
  const path = join(temporaryDirectory, fileName);
  writeFileSync(path, new TextEncoder().encode(text));
  return path;
}

/**
 * Loads a spec and returns it with the diagnostics that load recorded, or the fatal that stopped it.
 */
function load(path: string): ILoadOutcome {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  try {
    const spec = specLoaderService.load(path, collector);
    return { spec, diagnostics: collector.list(), stopped: null };
  } catch (error) {
    if (error instanceof PipelineStoppedException) {
      return { spec: null, diagnostics: collector.list(), stopped: error };
    }
    throw error;
  }
}

describe('SpecLoaderService', () => {
  it('loads YAML and JSON specs identically', () => {
    const fromYaml = load(fixturePath('accounts.yaml'));
    const fromJson = load(fixturePath('accounts.json'));
    // Detection is by content: the same JSON text under a `.yaml` name still loads.
    const jsonUnderYamlName = load(
      writeText('json-body.yaml', JSON.stringify(fromYaml.spec?.document)),
    );

    expect(fromYaml.diagnostics).toEqual([]);
    expect(fromYaml.spec).not.toBeNull();
    expect(fromJson.spec?.document).toEqual(fromYaml.spec?.document);
    expect(jsonUnderYamlName.spec?.document).toEqual(fromYaml.spec?.document);
    expect(fromYaml.spec?.openapiVersion).toBe('3.0');
    expect(fromJson.spec?.openapiVersion).toBe('3.0');
  });

  it('reports the line of #/paths/~1accounts/get', () => {
    const { spec } = load(fixturePath('accounts.yaml'));

    expect(spec?.positions.positionOf('/paths/~1accounts/get')).toEqual({
      file: fixturePath('accounts.yaml').replaceAll('\\', '/'),
      line: 7,
      column: 5,
      jsonPointer: '/paths/~1accounts/get',
    });
    expect(spec?.positions.positionOf('/paths/~1nope')).toBeNull();
  });

  it('a 2.0 document raises OpenAPISpecFatalError naming Swagger 2 support in M1', () => {
    const { diagnostics, stopped } = load(fixturePath('swagger2.yaml'));

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]?.code).toBe('OpenAPISpecFatalError');
    expect(diagnostics[0]?.severity).toBe('fatal');
    expect(diagnostics[0]?.message).toContain('Swagger 2');
    expect(diagnostics[0]?.message).toContain('M1');
    expect(diagnostics[0]?.location.spec).toMatchObject({ line: 1, jsonPointer: '/swagger' });
  });

  it('raises a fatal at the syntax error of a malformed document', () => {
    const { diagnostics, stopped } = load(
      writeText('malformed.yaml', 'openapi: 3.0.3\npaths: [\n'),
    );

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics[0]?.code).toBe('OpenAPISpecFatalError');
    expect(diagnostics[0]?.location.spec?.line).toBeGreaterThan(0);
  });

  it.each([
    ['an unsupported version', 'openapi: 4.0.0\ninfo: {title: t, version: v}\npaths: {}\n'],
    [
      'an unquoted number as the version',
      'openapi: 3.0\ninfo: {title: t, version: v}\npaths: {}\n',
    ],
    ['no version field', 'info: {title: t, version: v}\npaths: {}\n'],
    ['a document that is not a mapping', '- just\n- a list\n'],
  ])('raises a fatal for %s', (_name, source) => {
    const { diagnostics, stopped } = load(writeText('rejected.yaml', source));

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['OpenAPISpecFatalError']);
  });

  it('reports a missing info and a malformed operation as OAS/NotValid errors and returns null', () => {
    const { spec, diagnostics, stopped } = load(
      writeText('not-valid.yaml', 'openapi: 3.0.3\npaths:\n  /a:\n    get:\n      tags: nope\n'),
    );

    expect(stopped).toBeNull();
    expect(spec).toBeNull();
    expect(diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.severity])).toEqual([
      ['OAS/NotValid', 'error'],
      ['OAS/NotValid', 'error'],
    ]);
    expect(diagnostics.map((diagnostic) => diagnostic.location.spec?.jsonPointer)).toEqual([
      '',
      '/paths/~1a/get/tags',
    ]);
    expect(diagnostics[0]?.message).toContain("must have required property 'info'");
    expect(diagnostics[1]?.message).toContain('/paths/~1a/get/tags: must be array');
    expect(diagnostics[1]?.location.spec).toMatchObject({ line: 5, column: 7 });
  });

  it('an unquoted number as info.version is one non-fatal OAS/NotValid error', () => {
    const { spec, diagnostics, stopped } = load(
      writeText(
        'number-version.yaml',
        'openapi: 3.0.3\ninfo: {title: x, version: 1.0}\npaths: {}\n',
      ),
    );

    expect(stopped).toBeNull();
    expect(spec).toBeNull();
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]?.code).toBe('OAS/NotValid');
    expect(diagnostics[0]?.severity).toBe('error');
    expect(diagnostics[0]?.message).toContain('/info/version: must be string');
  });

  it('a missing info.version is one OAS/NotValid warning at /info, and the spec still loads (D28)', () => {
    const { spec, diagnostics, stopped } = load(
      writeText('no-version.yaml', 'openapi: 3.1.0\ninfo:\n  title: x\npaths: {}\n'),
    );

    expect(stopped).toBeNull();
    expect(spec).not.toBeNull();
    expect(
      diagnostics.map(({ location, ...diagnostic }) => ({
        ...diagnostic,
        jsonPointer: location.spec?.jsonPointer,
        line: location.spec?.line,
        column: location.spec?.column,
        config: location.config,
      })),
    ).toEqual([
      {
        code: 'OAS/NotValid',
        severity: 'warning',
        message:
          "The spec is not valid OpenAPI at /info: must have required property 'version'. Stainless builds such a spec, so stainlex carries on.",
        jsonPointer: '/info',
        line: 2,
        column: 1,
        config: null,
        target: null,
        fix: null,
      },
    ]);
  });

  it('a missing info.version beside another shape problem leaves that problem an error', () => {
    const { spec, diagnostics } = load(
      writeText(
        'no-version-bad-tags.yaml',
        'openapi: 3.1.0\ninfo: {title: x}\npaths:\n  /a:\n    get: {tags: x}\n',
      ),
    );

    expect(spec).toBeNull();
    expect(diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.severity])).toEqual([
      ['OAS/NotValid', 'error'],
    ]);
    expect(diagnostics[0]?.message).toContain('/paths/~1a/get/tags: must be array');
  });

  it('words a union-type failure by its accepted types, not by a branch', () => {
    const { diagnostics } = load(
      writeText(
        'bad-type.yaml',
        'openapi: 3.0.3\ninfo: {title: t, version: v}\ncomponents:\n  schemas:\n    A:\n      type: 5\n',
      ),
    );

    expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
      'The spec is not valid OpenAPI at /components/schemas/A/type: must be string or array.',
    ]);
  });

  it.each([
    ['only webhooks', 'webhooks-only-31.yaml'],
    ['only components', 'components-only-31.yaml'],
  ])('loads a 3.1 document with %s and no paths, with no diagnostics', (_name, fileName) => {
    const { spec, diagnostics } = load(fixturePath(fileName));

    expect(diagnostics).toEqual([]);
    expect(spec).not.toBeNull();
    expect(spec?.document.paths).toBeUndefined();
  });

  it('loads x- extensions, boolean schemas, object enum members and $ref security schemes', () => {
    const { spec, diagnostics } = load(fixturePath('loose-31.yaml'));

    expect(diagnostics).toEqual([]);
    expect(Object.keys(spec?.document.paths ?? {})).toEqual(['/things']);
    expect(Object.keys(spec?.document.paths?.['/things']?.get?.responses ?? {})).toEqual(['200']);
    expect(spec?.document.paths?.['/things']?.get?.responses?.['200']?.content).toMatchObject({
      'application/json': { schema: { type: 'array', items: true } },
    });
    expect(spec?.document.components?.schemas?.Thing).toMatchObject({
      properties: {
        anything: true,
        never: false,
        kind: { enum: ['a', { nested: 1 }, [1, 2], null] },
      },
      additionalProperties: false,
    });
    expect(spec?.document.components?.securitySchemes?.shared).toEqual({
      $ref: '#/components/securitySchemes/real',
    });
  });

  it('raises a fatal with no location when the file does not exist', () => {
    const { diagnostics, stopped } = load(join(temporaryDirectory, 'absent.yaml'));

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics[0]?.location.spec).toBeNull();
  });

  it('raises the same fatal, not an internal fault, when the spec is a directory', () => {
    const { diagnostics, stopped } = load(temporaryDirectory);

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['OpenAPISpecFatalError']);
    expect(diagnostics[0]?.message).toMatch(/cannot be read: EISDIR/);
  });

  it('reports every duplicate mapping key as OAS/DuplicateKey at its position', () => {
    const { spec, diagnostics } = load(fixturePath('duplicate-key.yaml'));

    expect(spec).not.toBeNull();
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]?.code).toBe('OAS/DuplicateKey');
    expect(diagnostics[0]?.severity).toBe('error');
    expect(diagnostics[0]?.location.spec).toMatchObject({
      line: 11,
      column: 11,
      jsonPointer: '/paths/~1accounts/get/responses/200/description',
    });
  });

  it('normalises a 3.1 type [T, "null"] to T plus nullable on read', () => {
    const { spec, diagnostics } = load(fixturePath('nullable-31.yaml'));

    expect(diagnostics).toEqual([]);
    expect(spec?.openapiVersion).toBe('3.1');
    const account = spec?.document.components?.schemas?.Account;
    expect(account).toMatchObject({ type: 'object', nullable: true });
    expect(account?.properties).toMatchObject({ score: { type: ['integer', 'number'] } });
    const inline =
      spec?.document.paths?.['/accounts']?.get?.responses?.['200']?.content?.['application/json']
        ?.schema;
    expect(inline).toMatchObject({
      type: 'object',
      nullable: true,
      properties: {
        closedAt: { type: 'string', nullable: true },
        tags: { items: { type: 'string', nullable: true } },
      },
    });
  });

  it('reads a BOM-prefixed CRLF file at the same positions as its plain twin', () => {
    const plain = 'openapi: 3.0.3\ninfo: {title: t, version: v}\npaths:\n  /a:\n    get: {}\n';
    const crlf = `\uFEFF${plain.replaceAll('\n', '\r\n')}`;
    const plainSpec = load(writeText('plain.yaml', plain)).spec;
    const crlfSpec = load(writeText('crlf.yaml', crlf)).spec;

    expect(crlfSpec?.positions.positionOf('/paths/~1a/get')).toMatchObject({ line: 5, column: 5 });
    expect(crlfSpec?.document).toEqual(plainSpec?.document);
  });

  it('two loads give the same hash and the same path order', () => {
    const first = load(fixturePath('accounts.yaml')).spec;
    const second = load(fixturePath('accounts.yaml')).spec;

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(inputHashService.md5Hex(first?.rawBytes ?? new Uint8Array())).toBe(
      inputHashService.md5Hex(second?.rawBytes ?? new Uint8Array()),
    );
    expect(Object.keys(first?.document.paths ?? {})).toEqual(['/accounts', '/accounts/{id}']);
    expect(Object.keys(second?.document.paths ?? {})).toEqual(
      Object.keys(first?.document.paths ?? {}),
    );
  });
});
