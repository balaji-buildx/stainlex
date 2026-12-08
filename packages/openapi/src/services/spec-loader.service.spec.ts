import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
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
import { NodeRemoteDocumentFetcher } from './node.remote-document-fetcher.js';

const { specLoaderService, inputHashService } = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
  new NodeRemoteDocumentFetcher(null),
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
async function load(path: string): Promise<ILoadOutcome> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  try {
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
    return { spec, diagnostics: collector.list(), stopped: null };
  } catch (error) {
    if (error instanceof PipelineStoppedException) {
      return { spec: null, diagnostics: collector.list(), stopped: error };
    }
    throw error;
  }
}

/** The POSIX spelling the loader records a local file under. */
function toPosixPath(path: string): string {
  return path.split(sep).join('/');
}

describe('SpecLoaderService', () => {
  it('records every local file it tries to read, the broken $ref target and a missing one included, even when the load stops', async () => {
    const root = writeText(
      'reads-root.yaml',
      [
        'openapi: 3.1.0',
        'info: { title: t, version: "1" }',
        'paths: {}',
        'components:',
        '  schemas:',
        "    Missing: { $ref: './reads-missing.yaml' }",
        "    Broken: { $ref: './reads-broken.yaml' }",
        '',
      ].join('\n'),
    );
    const broken = writeText('reads-broken.yaml', 'type: [object\n');
    const readPaths: string[] = [];

    const loading = specLoaderService.load(
      {
        specPaths: [root],
        allowRemoteRefs: false,
        transforms: [],
        configPositions: null,
        readPaths,
      },
      new DiagnosticCollector(diagnosticCatalogue),
    );

    await expect(loading).rejects.toBeInstanceOf(PipelineStoppedException);
    expect(readPaths).toEqual([
      toPosixPath(root),
      toPosixPath(join(temporaryDirectory, 'reads-missing.yaml')),
      toPosixPath(broken),
    ]);
  });

  it('stops on an alias bomb with a fatal at its first alias, never an internal error', async () => {
    const aliasBomb = readFileSync(fixturePath('../yaml/alias-bomb.yaml'), 'utf8');
    const root = writeText(
      'alias-bomb.yaml',
      ['openapi: 3.1.0', 'info: { title: t, version: "1" }', 'paths: {}', aliasBomb].join('\n'),
    );

    const outcome = await load(root);

    expect(outcome.stopped).toBeInstanceOf(PipelineStoppedException);
    expect(outcome.stopped?.diagnostic).toMatchObject({
      code: 'OpenAPISpecFatalError',
      location: { spec: { file: toPosixPath(root), line: 8, column: 10, jsonPointer: '' } },
    });
    expect(outcome.stopped?.diagnostic.message).toContain('Excessive alias count');
  });

  it('loads YAML and JSON specs identically', async () => {
    const fromYaml = await load(fixturePath('accounts.yaml'));
    const fromJson = await load(fixturePath('accounts.json'));
    // Detection is by content: the same JSON text under a `.yaml` name still loads.
    const jsonUnderYamlName = await load(
      writeText('json-body.yaml', JSON.stringify(fromYaml.spec?.document)),
    );

    expect(fromYaml.diagnostics).toEqual([]);
    expect(fromYaml.spec).not.toBeNull();
    expect(fromJson.spec?.document).toEqual(fromYaml.spec?.document);
    expect(jsonUnderYamlName.spec?.document).toEqual(fromYaml.spec?.document);
    expect(fromYaml.spec?.openapiVersion).toBe('3.0');
    expect(fromJson.spec?.openapiVersion).toBe('3.0');
  });

  it('reports the line of #/paths/~1accounts/get', async () => {
    const { spec } = await load(fixturePath('accounts.yaml'));

    expect(spec?.positions.positionOf('/paths/~1accounts/get')).toEqual({
      file: fixturePath('accounts.yaml').replaceAll('\\', '/'),
      line: 7,
      column: 5,
      jsonPointer: '/paths/~1accounts/get',
    });
    expect(spec?.positions.positionOf('/paths/~1nope')).toBeNull();
  });

  it('a 2.0 document is upgraded to 3.0 with one OAS/Swagger2Upgraded note', async () => {
    const { spec, diagnostics, stopped } = await load(fixturePath('swagger2.yaml'));

    expect(stopped).toBeNull();
    expect(diagnostics.map(({ code }) => code)).toEqual(['OAS/Swagger2Upgraded']);
    expect(diagnostics[0]?.location.spec).toMatchObject({ line: 1, jsonPointer: '/swagger' });
    expect(spec?.openapiVersion).toBe('3.0');
    expect(spec?.positions.positionOf('/paths/~1pets/get')).toMatchObject({
      line: 7,
      jsonPointer: '/paths/~1pets/get',
    });
  });

  it('raises a fatal at the syntax error of a malformed document', async () => {
    const { diagnostics, stopped } = await load(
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
  ])('raises a fatal for %s', async (_name, source) => {
    const { diagnostics, stopped } = await load(writeText('rejected.yaml', source));

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['OpenAPISpecFatalError']);
  });

  it('reports a missing info and a malformed operation as OAS/NotValid errors and returns null', async () => {
    const { spec, diagnostics, stopped } = await load(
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

  it('reports a server with no url or a variable with no default as OAS/NotValid', async () => {
    const { spec, diagnostics } = await load(
      writeText(
        'bad-servers.yaml',
        'openapi: 3.0.3\ninfo:\n  title: T\nservers:\n  - description: no url\n  - url: https://{a}.example.com\n    variables:\n      a:\n        enum: [x]\n',
      ),
    );

    expect(spec).toBeNull();
    expect(diagnostics.map((diagnostic) => diagnostic.location.spec?.jsonPointer)).toEqual([
      '/servers/0',
      '/servers/1/variables/a',
    ]);
  });

  it('checks every typed schema key: a discriminator, title, bound, length or flag of the wrong type is OAS/NotValid', async () => {
    const { spec, diagnostics } = await load(
      writeText(
        'schema-keys.yaml',
        [
          'openapi: 3.1.0',
          'info: { title: t, version: "1" }',
          'paths: {}',
          'components:',
          '  schemas:',
          '    Pet: { oneOf: [{ type: string }, { type: integer }], discriminator: { propertyName: 5 } }',
          "    Flagged: { type: string, deprecated: 'yes', title: 5, readOnly: 'no' }",
          "    Bounded: { type: integer, minimum: '5', exclusiveMinimum: 'x', maxLength: 1.5 }",
          '',
        ].join('\n'),
      ),
    );

    expect(spec).toBeNull();
    expect(diagnostics.map((diagnostic) => diagnostic.location.spec?.jsonPointer)).toEqual([
      '/components/schemas/Pet/discriminator/propertyName',
      '/components/schemas/Flagged/deprecated',
      '/components/schemas/Flagged/title',
      '/components/schemas/Flagged/readOnly',
      '/components/schemas/Bounded/minimum',
      '/components/schemas/Bounded/exclusiveMinimum',
      '/components/schemas/Bounded/maxLength',
    ]);
    expect(new Set(diagnostics.map((diagnostic) => diagnostic.code))).toEqual(
      new Set(['OAS/NotValid']),
    );
  });

  it('an unquoted number as info.version is one non-fatal OAS/NotValid error', async () => {
    const { spec, diagnostics, stopped } = await load(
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

  it('a missing info.version is one OAS/NotValid warning at /info, and the spec still loads (D28)', async () => {
    const { spec, diagnostics, stopped } = await load(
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

  it('a missing info.version beside another shape problem leaves that problem an error', async () => {
    const { spec, diagnostics } = await load(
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

  it('words a union-type failure by its accepted types, not by a branch', async () => {
    const { diagnostics } = await load(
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
  ])('loads a 3.1 document with %s and no paths, with no diagnostics', async (_name, fileName) => {
    const { spec, diagnostics } = await load(fixturePath(fileName));

    expect(diagnostics).toEqual([]);
    expect(spec).not.toBeNull();
    expect(spec?.document.paths).toBeUndefined();
  });

  it('loads x- extensions, boolean schemas, object enum members and $ref security schemes', async () => {
    const { spec, diagnostics } = await load(fixturePath('loose-31.yaml'));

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

  it('raises a fatal with no location when the file does not exist', async () => {
    const { diagnostics, stopped } = await load(join(temporaryDirectory, 'absent.yaml'));

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics[0]?.location.spec).toBeNull();
  });

  it('raises the same fatal, not an internal fault, when the spec is a directory', async () => {
    const { diagnostics, stopped } = await load(temporaryDirectory);

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['OpenAPISpecFatalError']);
    expect(diagnostics[0]?.message).toMatch(/cannot be read: EISDIR/);
  });

  it('reports every duplicate mapping key as OAS/DuplicateKey at its position', async () => {
    const { spec, diagnostics } = await load(fixturePath('duplicate-key.yaml'));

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

  it('normalises a 3.1 type [T, "null"] to T plus nullable on read', async () => {
    const { spec, diagnostics } = await load(fixturePath('nullable-31.yaml'));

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

  it('normalises [T, "null"] inside components.parameters, requestBodies and responses', async () => {
    const { spec } = await load(fixturePath('nullable-31.yaml'));

    const components = spec?.document.components;
    expect(components?.parameters?.Cursor?.schema).toMatchObject({
      type: 'string',
      nullable: true,
    });
    expect(
      components?.requestBodies?.NewAccount?.content?.['application/json']?.schema,
    ).toMatchObject({ type: 'object', nullable: true });
    expect(components?.responses?.AccountList?.content?.['application/json']?.schema).toMatchObject(
      {
        type: 'array',
        nullable: true,
      },
    );
  });

  it('reads a BOM-prefixed CRLF file at the same positions as its plain twin', async () => {
    const plain = 'openapi: 3.0.3\ninfo: {title: t, version: v}\npaths:\n  /a:\n    get: {}\n';
    const crlf = `\uFEFF${plain.replaceAll('\n', '\r\n')}`;
    const plainSpec = (await load(writeText('plain.yaml', plain))).spec;
    const crlfSpec = (await load(writeText('crlf.yaml', crlf))).spec;

    expect(crlfSpec?.positions.positionOf('/paths/~1a/get')).toMatchObject({ line: 5, column: 5 });
    expect(crlfSpec?.document).toEqual(plainSpec?.document);
  });

  it('two loads give the same hash and the same path order', async () => {
    const first = (await load(fixturePath('accounts.yaml'))).spec;
    const second = (await load(fixturePath('accounts.yaml'))).spec;

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(inputHashService.hashSpecSources(first?.sourceFiles ?? [])).toBe(
      inputHashService.hashSpecSources(second?.sourceFiles ?? []),
    );
    expect(Object.keys(first?.document.paths ?? {})).toEqual(['/accounts', '/accounts/{id}']);
    expect(Object.keys(second?.document.paths ?? {})).toEqual(
      Object.keys(first?.document.paths ?? {}),
    );
  });

  it('a spec split into root.yaml and schemas/account.yaml loads to the same document as its single-file twin', async () => {
    const acmeDirectory = fileURLToPath(
      new URL('../../../../test/fixtures/acme/', import.meta.url),
    );
    const single = await load(join(acmeDirectory, 'm0/openapi.yml'));
    const split = await load(join(acmeDirectory, 'm1/openapi/root.yaml'));

    expect(split.diagnostics).toEqual([]);
    expect(split.spec?.document).toEqual(single.spec?.document);
    expect(split.spec?.sourceFiles).toHaveLength(2);
  });

  it('keeps the bundled data before normalisation beside the normalised document', async () => {
    const { spec } = await load(fixturePath('nullable-31.yaml'));

    expect(spec?.bundledDocument.components).toMatchObject({
      schemas: { Account: { type: ['object', 'null'] } },
    });
    expect(spec?.document.components?.schemas?.Account).toMatchObject({ nullable: true });
  });
});

describe('SpecLoaderService webhooks (F17)', () => {
  it('normalises [T, "null"] inside a 3.1 webhook body, as inside paths (F17)', async () => {
    const { spec, diagnostics } = await load(
      writeText(
        'webhook-nullable-31.yaml',
        [
          'openapi: 3.1.0',
          'info: {title: t, version: v}',
          'webhooks:',
          '  cardCreated:',
          '    post:',
          '      requestBody:',
          '        content:',
          '          application/json:',
          '            schema: {type: [object, "null"], properties: {id: {type: [string, "null"]}}}',
          '',
        ].join('\n'),
      ),
    );

    expect(diagnostics).toEqual([]);
    expect(
      spec?.document.webhooks?.cardCreated?.post?.requestBody?.content?.['application/json']
        ?.schema,
    ).toEqual({
      type: 'object',
      nullable: true,
      properties: { id: { type: 'string', nullable: true } },
    });
  });

  it.each([
    ['a null entry', '  broken: null'],
    ['parameters that are not a list', '  broken: {parameters: oops}'],
  ])(
    'reports a 3.1 webhooks entry with %s as OAS/NotValid, never a TypeError (F17)',
    async (_name, entryLine) => {
      const { spec, diagnostics } = await load(
        writeText(
          'webhook-malformed-31.yaml',
          ['openapi: 3.1.0', 'info: {title: t, version: v}', 'webhooks:', entryLine, ''].join('\n'),
        ),
      );

      expect(spec).toBeNull();
      expect(diagnostics.map(({ code, location }) => [code, location.spec?.jsonPointer])).toEqual([
        ['OAS/NotValid', expect.stringMatching(/^\/webhooks\/broken/)],
      ]);
    },
  );

  it('keeps an x- webhook name, which a 3.1 webhooks map may hold (F17)', async () => {
    const { spec, diagnostics } = await load(
      writeText(
        'webhook-x-name-31.yaml',
        [
          'openapi: 3.1.0',
          'info: {title: t, version: v}',
          'webhooks:',
          '  x-card: {post: {}}',
          '',
        ].join('\n'),
      ),
    );

    expect(diagnostics).toEqual([]);
    expect(Object.keys(spec?.document.webhooks ?? {})).toEqual(['x-card']);
  });

  it('reads no webhooks from a 3.0 document, which has no such field, and does not validate them (F17)', async () => {
    const { spec, diagnostics } = await load(
      writeText(
        'webhook-30.yaml',
        [
          'openapi: 3.0.3',
          'info: {title: t, version: v}',
          'paths: {}',
          'webhooks:',
          '  broken: null',
          '',
        ].join('\n'),
      ),
    );

    expect(diagnostics).toEqual([]);
    expect(spec?.document.webhooks).toBeUndefined();
  });
});
