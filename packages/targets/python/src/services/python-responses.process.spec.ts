import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type ISdkModel, PrimitiveKind, TypeReferenceKind } from '@stainlex/sdk-model';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { requirePythonWheelhouse } from '../../../../../tools/seed-python-wheelhouse.mjs';
import { buildConformanceFixtureModel } from '../../test/fixture-model.js';
import {
  installPython,
  installTimeoutMs,
  repositoryRoot,
  writeFiles,
} from '../../test/python-process.js';
import { createTestPythonModule, withPythonPackage } from './python-fixture.spec-support.js';

/** A schema-less value, what the SDK model reads `{}` as. */
const unknownType = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.unknown,
  format: null,
  constraints: null,
  isNullable: false,
  isRecursionCut: false,
} as const;

/**
 * The `auth` fixture with `records.list` returning `{}` and `records.search` a map of anything, the
 * two other shapes task 436 writes.
 */
function withSchemalessAndMapResponses(model: ISdkModel): ISdkModel {
  return {
    ...model,
    resources: model.resources.map((resource) => ({
      ...resource,
      methods: resource.methods.map((method) => {
        if (method.name === 'list') {
          return { ...method, responseType: unknownType };
        }
        return method.name === 'search'
          ? {
              ...method,
              responseType: {
                kind: TypeReferenceKind.object,
                properties: [],
                additionalProperties: unknownType,
                isClosed: false,
                composedModels: [],
                unmergedTypes: [],
                objectConstraints: null,
                isNullable: false,
                isEmptyObject: false,
                nestedName: null,
                hasArraySuffix: false,
                namingOverrides: [],
              },
            }
          : method;
      }),
    })),
  };
}

/** The head of each script: a client whose transport answers every request with `body`. */
const scriptHead = [
  'import sys, asyncio',
  'sys.path.insert(0, "src")',
  'import httpx',
  'from acme import Conformance, AsyncConformance',
  'def handler(request):',
  '    return httpx.Response(200, json=body)',
  'client = Conformance(query_key="q", http_client=httpx.Client(transport=httpx.MockTransport(handler)))',
  'async_client = AsyncConformance(query_key="q", http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))',
];

/** The fixture as it is: both list responses read as a list of `Record`, sync and async. */
const listScript = [
  ...scriptHead,
  'from acme.types import Record, RecordListResponse, RecordSearchResponse',
  'body = [{"id": "r1"}, {"id": "r2"}]',
  'records = client.records.list()',
  'assert [record.id for record in records] == ["r1", "r2"], records',
  'assert all(isinstance(record, Record) for record in records), records',
  'found = asyncio.run(async_client.records.search())',
  'assert isinstance(found, list) and isinstance(found[0], Record), found',
  'assert RecordListResponse == RecordSearchResponse',
].join('\n');

/** The schema-less response read as the JSON it is, the map as a dict. */
const schemalessScript = [
  ...scriptHead,
  'body = {"anything": [1, "two"]}',
  'assert client.records.list() == {"anything": [1, "two"]}',
  'assert asyncio.run(async_client.records.search()) == {"anything": [1, "two"]}',
].join('\n');

describe('the responses that are not declared models, run offline under both Pydantic majors (M5a task 436)', () => {
  let root: string;
  let pythons: Map<1 | 2, string>;

  beforeAll(async () => {
    requirePythonWheelhouse(repositoryRoot);
    root = mkdtempSync(join(tmpdir(), 'stainlex-python-responses-'));
    const auth = withPythonPackage(await buildConformanceFixtureModel('auth'), 'acme');
    const { pythonWriter } = createTestPythonModule();
    const context = { generatorVersion: '0.0.0-test' };
    writeFiles(join(root, 'lists'), await pythonWriter.write(auth, context));
    writeFiles(
      join(root, 'schemaless'),
      await pythonWriter.write(withSchemalessAndMapResponses(auth), context),
    );
    pythons = new Map([
      [2, await installPython(root, 2)],
      [1, await installPython(root, 1)],
    ]);
  }, installTimeoutMs);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /** Runs a script in a build's folder and says what it wrote to stderr. */
  function run(pydanticMajor: 1 | 2, build: string, script: string): string {
    const result = spawnSync(pythons.get(pydanticMajor) ?? '', ['-I', '-c', script], {
      cwd: join(root, build),
      encoding: 'utf8',
    });
    return `${result.status ?? 'killed'} ${result.stderr}`;
  }

  it.each([2, 1] as const)(
    'reads a list response as its alias of models, under Pydantic v%i',
    (pydanticMajor) => {
      expect(run(pydanticMajor, 'lists', listScript)).toBe('0 ');
    },
  );

  it.each([2, 1] as const)(
    'reads a schema-less response as object and a map as its Dict alias, under Pydantic v%i',
    (pydanticMajor) => {
      expect(run(pydanticMajor, 'schemaless', schemalessScript)).toBe('0 ');
    },
  );
});
