import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';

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
import { ReferenceBoundaryService } from './reference-boundary.service.js';

const { specLoaderService } = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
  new NodeRemoteDocumentFetcher(null),
);
const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-reference-boundary-'));

/**
 * TEST-NET-1 (RFC 5737), whose hosts never answer: on Windows, touching a UNC path on it stalls
 * for about 20 s while SMB tries to connect, so a refusal that is fast never reached the network.
 */
const unroutableNetwork = '192.0.2';

/** How long a refusal may take: far below the stall a network touch would cause. */
const refusalLimitMs = 3_000;

/** What a secret outside the boundary holds; it must never reach the bundle. */
const secretText = 'Secret: { type: string, description: do-not-ship }\n';

interface IBoundaryLoad {
  spec: ISpecDocument | null;
  diagnostics: readonly IDiagnostic[];
  readPaths: readonly string[];
}

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

/**
 * Writes a file below the scratch directory, creating its directory.
 *
 * @param relativePath - the file, `/`-separated, below the scratch directory.
 * @param text - its contents.
 * @returns its absolute path.
 */
function writeScratchFile(relativePath: string, text: string): string {
  const path = join(scratchDirectory, ...relativePath.split('/'));
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
  return path;
}

/**
 * Writes a root spec whose one component schema is a `$ref`.
 *
 * @param relativePath - the root, below the scratch directory.
 * @param reference - the component's `$ref`.
 * @returns the root's path.
 */
function writeRoot(relativePath: string, reference: string): string {
  return writeScratchFile(
    relativePath,
    [
      'openapi: 3.1.0',
      'info: { title: t, version: "1" }',
      'paths: {}',
      'components:',
      '  schemas:',
      `    Shared: { $ref: '${reference}' }`,
      '',
    ].join('\n'),
  );
}

/** Loads a root spec, keeping its findings and the local files it tried to read. */
async function load(rootPath: string): Promise<IBoundaryLoad> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const readPaths: string[] = [];
  try {
    const spec = await specLoaderService.load(
      {
        specPaths: [rootPath],
        allowRemoteRefs: false,
        readPaths,
        transforms: [],
        configPositions: null,
      },
      collector,
    );
    return { spec, diagnostics: collector.list(), readPaths };
  } catch (error) {
    if (error instanceof PipelineStoppedException) {
      return { spec: null, diagnostics: collector.list(), readPaths };
    }
    throw error;
  }
}

/** Says that a load refused its one `$ref` at the `$ref`, and never read or bundled the target. */
function expectRefused(outcome: IBoundaryLoad, rootPath: string): void {
  expect(
    outcome.diagnostics.map(({ code, severity, location }) => ({ code, severity, location })),
  ).toEqual([
    {
      code: 'Schema/ExternalReference',
      severity: 'error',
      location: {
        spec: {
          file: rootPath.split(sep).join('/'),
          line: 6,
          column: 15,
          jsonPointer: '/components/schemas/Shared/$ref',
        },
        config: null,
        surface: null,
      },
    },
  ]);
  expect(outcome.readPaths).toHaveLength(1);
  expect(JSON.stringify(outcome.spec?.bundledDocument ?? null)).not.toContain('do-not-ship');
}

describe('ReferenceBoundaryService', () => {
  // The scratch root holds a repository of its own, so the boundary never depends on whether an
  // ancestor of the temporary directory is a repository.
  writeScratchFile('repository/.git', 'gitdir: elsewhere\n');
  const secretPath = writeScratchFile('outside/secret.yml', secretText);

  it('refuses an absolute local $ref outside the repository holding the root spec', async () => {
    const rootPath = writeRoot(
      'repository/absolute/openapi.yml',
      `${secretPath.replaceAll('\\', '/')}#/Secret`,
    );

    expectRefused(await load(rootPath), rootPath);
  });

  it('refuses a ../ $ref that climbs past the repository, whether or not the target exists', async () => {
    const existing = writeRoot('repository/climb/openapi.yml', '../../outside/secret.yml#/Secret');
    const missing = writeRoot(
      'repository/missing/openapi.yml',
      '../../outside/nothing.yml#/Secret',
    );

    expectRefused(await load(existing), existing);
    expectRefused(await load(missing), missing);
  });

  it('refuses a ../ $ref past the root spec directory when no repository holds the spec', async (context) => {
    const rootPath = writeRoot('loose/api/openapi.yml', '../../outside/secret.yml#/Secret');
    if (new ReferenceBoundaryService().findBoundary(rootPath).isRepository) {
      // An ancestor of the temporary directory is a repository on this machine.
      context.skip();
    }

    expectRefused(await load(rootPath), rootPath);
  });

  it('refuses a $ref through a symlink inside the boundary that leads out of it', async (context) => {
    const rootPath = writeRoot('repository/linked/openapi.yml', './escape/secret.yml#/Secret');
    try {
      symlinkSync(
        join(scratchDirectory, 'outside'),
        join(scratchDirectory, 'repository', 'linked', 'escape'),
        'junction',
      );
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EPERM') {
        context.skip();
      }
      throw error;
    }

    expectRefused(await load(rootPath), rootPath);
  });

  it.each([
    ['a //host share', `//${unroutableNetwork}.1/share/x.yml#/Secret`],
    ['a //?/ namespaced path', `//?/UNC/${unroutableNetwork}.2/share/x.yml#/Secret`],
  ])(
    'refuses %s without touching the file system or the network',
    async (_kind, reference) => {
      const rootPath = writeRoot('repository/network/openapi.yml', reference);
      const started = performance.now();

      const outcome = await load(rootPath);

      expect(performance.now() - started).toBeLessThan(refusalLimitMs);
      expectRefused(outcome, rootPath);
    },
    refusalLimitMs * 10,
  );

  it.runIf(process.platform === 'win32')(
    'judges a backslash UNC path and a \\\\?\\ path outside without touching them',
    () => {
      const service = new ReferenceBoundaryService();
      const boundary = service.findBoundary(join(scratchDirectory, 'repository', 'openapi.yml'));
      const started = performance.now();

      expect(service.contains(boundary, `\\\\${unroutableNetwork}.3\\share\\x.yml`)).toBe(false);
      expect(service.contains(boundary, `\\\\?\\UNC\\${unroutableNetwork}.4\\share\\x.yml`)).toBe(
        false,
      );
      expect(performance.now() - started).toBeLessThan(refusalLimitMs);
    },
    refusalLimitMs * 10,
  );

  it('follows a ../shared $ref that stays inside the repository holding the root spec', async () => {
    writeScratchFile('repository/shared/types.yml', 'Shared: { type: string }\n');
    const rootPath = writeRoot('repository/api/openapi.yml', '../shared/types.yml#/Shared');

    const outcome = await load(rootPath);

    expect(outcome.diagnostics).toEqual([]);
    expect(outcome.spec?.bundledDocument).toMatchObject({
      components: { schemas: { Shared: { type: 'string' } } },
    });
  });
});
