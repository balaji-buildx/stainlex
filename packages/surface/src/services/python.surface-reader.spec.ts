import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
  IToolchain,
} from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { ParameterPassing } from '../enums/parameter-passing.enum.js';
import { SurfaceSymbolKind } from '../enums/surface-symbol-kind.enum.js';
import { SurfaceExtractionException } from '../exceptions/surface-extraction.exception.js';
import type { IPublicSurface } from '../interfaces/i-public-surface.js';
import { PythonSurfaceReader } from './python.surface-reader.js';
import { compareOrdinal } from './surface-type-text.js';

const repositoryRoot = join(import.meta.dirname, '..', '..', '..', '..');
const fixtures = join(repositoryRoot, 'test', 'fixtures', 'surface', 'python');
const referenceCache = join(repositoryRoot, 'test', 'reference', '.cache');

/**
 * Runs each request with `spawnSync` and records it. Core's `ChildProcessService` is the production
 * runner; surface cannot import core, as repo cannot.
 */
class RecordingProcessRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    const child = spawnSync(request.command, request.args, {
      cwd: request.cwd,
      encoding: 'utf8',
      maxBuffer: request.outputLimitChars,
    });
    return Promise.resolve({
      exitCode: child.status,
      signal: child.signal,
      timedOut: false,
      spawnError: child.error?.message ?? null,
      stdout: child.stdout,
      stderr: child.stderr,
      output: child.stdout + child.stderr,
      outputHead: child.stdout + child.stderr,
      outputChars: child.stdout.length + child.stderr.length,
      isOutputCut: false,
    });
  }
}

/** The first of `python3` and `python` that starts, standing in for core's `ToolchainService`. */
const pythonExecutable =
  ['python3', 'python'].find((name) => spawnSync(name, ['--version']).status === 0) ?? 'python';

const toolchain: IToolchain = { resolve: () => pythonExecutable };
const processRunner = new RecordingProcessRunner();
const reader = new PythonSurfaceReader(toolchain, processRunner);

/** A pinned SDK's directory in the reference cache, and the name of its committed golden hash. */
interface IPinnedPythonSdk {
  cacheDirectory: string;
  golden: string;
}

const pinnedSdks: IPinnedPythonSdk[] = [
  { cacheDirectory: 'anthropic-sdk-python-0.90.0-source', golden: 'anthropic-sdk-python-0.90.0' },
  { cacheDirectory: 'isaacus-python-12b6674c-source', golden: 'isaacus-python-12b6674c' },
];

const isCachePresent = pinnedSdks.every((sdk) =>
  existsSync(join(referenceCache, sdk.cacheDirectory)),
);

/**
 * Reads one small fixture SDK.
 *
 * @param fixture - the fixture's directory name.
 * @returns its surface.
 */
async function readFixture(fixture: string): Promise<IPublicSurface> {
  return reader.read(join(fixtures, fixture));
}

describe('PythonSurfaceReader on the pinned reference SDKs', () => {
  it.skipIf(!isCachePresent)(
    'reads Anthropic.messages.create with keyword parameters',
    async () => {
      const surface = await reader.read(join(referenceCache, pinnedSdks[0]?.cacheDirectory ?? ''));
      const create = surface.symbols.find((symbol) => symbol.path === 'Anthropic.messages.create');

      expect(surface.target).toBe('python');
      expect(create?.kind).toBe(SurfaceSymbolKind.method);
      expect(create?.parameters.find((parameter) => parameter.name === 'max_tokens')).toEqual({
        name: 'max_tokens',
        passing: ParameterPassing.keyword,
        isOptional: false,
      });
      expect(create?.parameters.find((parameter) => parameter.name === 'stream')?.isOptional).toBe(
        true,
      );
      expect(create?.parameters.every((p) => p.passing === ParameterPassing.keyword)).toBe(true);
    },
  );

  it.skipIf(!isCachePresent).each(pinnedSdks)(
    'the canonical JSON matches the committed golden for $golden',
    async ({ cacheDirectory, golden }) => {
      const canonical = await reader.readCanonicalJson(join(referenceCache, cacheDirectory));
      const expected = readFileSync(join(fixtures, `${golden}.surface.sha256`), 'utf8').trim();

      expect(createHash('sha256').update(canonical).digest('hex')).toBe(expected);
      expect(canonical.endsWith('\n')).toBe(true);
      expect(canonical).not.toContain('\r');
    },
  );
});

describe('PythonSurfaceReader on the fixture SDKs', () => {
  it('lists symbols in ordinal order and runs Python isolated, given the SDK directory', async () => {
    const surface = await readFixture('shapes');
    const paths = surface.symbols.map((symbol) => symbol.path);

    expect(paths).toEqual([...paths].sort(compareOrdinal));
    const request = processRunner.requests.at(-1);
    expect(request?.args.slice(0, 1)).toEqual(['-I']);
    expect(request?.args.at(-1)).toBe(join(fixtures, 'shapes'));
    expect(request?.isEnvironmentIsolated).toBe(true);
  });

  it('merges overloads by keyword and keeps keyword-only after `*`', async () => {
    const surface = await readFixture('shapes');
    const create = surface.symbols.find((symbol) => symbol.path === 'DemoClient.items.create');
    const helper = surface.symbols.find((symbol) => symbol.path === 'helper');

    expect(create?.parameters).toEqual([
      { name: 'name', passing: ParameterPassing.keyword, isOptional: false },
      { name: 'stream', passing: ParameterPassing.keyword, isOptional: true },
      { name: 'retries', passing: ParameterPassing.keyword, isOptional: true },
    ]);
    expect(create?.typeText).toBe(
      '((*, name: str, stream: Literal[False] = ...) -> Message) & ' +
        '((*, name: str, stream: Literal[True], retries: int) -> Iterator[Message])',
    );
    expect(helper?.typeText).toBe('(value: int, /, scale: float = ..., *, label: str) -> str');
    expect(helper?.parameters).toEqual([
      { name: 'value', passing: ParameterPassing.positional, isOptional: false },
      { name: 'scale', passing: ParameterPassing.keyword, isOptional: true },
      { name: 'label', passing: ParameterPassing.keyword, isOptional: false },
    ]);
  });

  it('reads rest parameters, `async` and a nullable return', async () => {
    const surface = await readFixture('shapes');
    const get = surface.symbols.find((symbol) => symbol.path === 'DemoClient.items.get');
    const stream = surface.symbols.find((symbol) => symbol.path === 'DemoClient.items.stream');

    expect(get?.parameters.map((parameter) => [parameter.name, parameter.passing])).toEqual([
      ['item_id', ParameterPassing.positional],
      ['expand', ParameterPassing.keyword],
      ['extras', ParameterPassing.rest],
      ['options', ParameterPassing.rest],
    ]);
    expect(get?.typeText).toContain('-> Message | None');
    expect(stream?.typeText).toBe('async (name: str) -> None');
  });

  it('reads TypedDict Required and NotRequired, and Pydantic fields with their defaults', async () => {
    const surface = await readFixture('shapes');
    const optionalityOf = (path: string): boolean | undefined =>
      surface.symbols.find((symbol) => symbol.path === path)?.isOptional;

    expect(optionalityOf('Params#name')).toBe(false);
    expect(optionalityOf('Params#limit')).toBe(true);
    expect(optionalityOf('Params#cursor')).toBe(true);
    expect(optionalityOf('Message#id')).toBe(false);
    expect(optionalityOf('Message#parent')).toBe(true);
    expect(optionalityOf('Message#tags')).toBe(true);
    expect(optionalityOf('Message#title')).toBe(false);
    expect(surface.symbols.find((symbol) => symbol.path === 'Message#parent')).toMatchObject({
      typeText: 'str | None',
      isNullable: true,
    });
  });

  it('reads Literal members, sorted, and enum members', async () => {
    const surface = await readFixture('shapes');
    const typeOf = (path: string): string | undefined =>
      surface.symbols.find((symbol) => symbol.path === path)?.typeText;

    expect(typeOf('Message#role')).toBe('Literal["assistant", "user"]');
    expect(typeOf('Color.RED')).toBe('"red"');
    expect(surface.symbols.find((symbol) => symbol.path === 'Color')?.kind).toBe(
      SurfaceSymbolKind.enum,
    );
  });

  it('includes inherited members and leaves out a name `__all__` does not list', async () => {
    const paths = (await readFixture('shapes')).symbols.map((symbol) => symbol.path);

    expect(paths).toContain('Message#created_at');
    expect(paths).not.toContain('not_exported');
    expect(paths).not.toContain('_private');
    expect(paths).not.toContain('DemoClient._internal');
  });

  it('lists a declaration once: members under its own name, aliases as symbols', async () => {
    const paths = (await readFixture('shapes')).symbols.map((symbol) => symbol.path);

    expect(paths).toEqual(
      expect.arrayContaining(['Client', 'DemoClient', 'Msg', 'models.Message']),
    );
    expect(paths).toContain('Message#id');
    expect(paths.filter((path) => path.endsWith('#id'))).toEqual(['Message#id']);
    expect(paths.some((path) => path.startsWith('Client#') || path.startsWith('Msg#'))).toBe(false);
    expect(paths.filter((path) => path.startsWith('DemoClient'))).toContain('DemoClient.items.get');
  });

  it('follows every public name of an `__init__.py` with no `__all__`, but no outside import', async () => {
    const paths = (await readFixture('no-all')).symbols.map((symbol) => symbol.path);

    expect(paths).toEqual(['Thing', 'Thing#grow', 'Thing#size', 'make']);
  });

  it('gives Breaking/SurfaceUnreadable naming a file that does not parse', async () => {
    const read = readFixture('broken');

    await expect(read).rejects.toBeInstanceOf(SurfaceExtractionException);
    await expect(read).rejects.toThrow(/demo\/oops\.py/);
    await expect(read).rejects.toMatchObject({
      diagnosticCode: 'Breaking/SurfaceUnreadable',
      reportedPaths: [join(fixtures, 'broken', 'demo', 'oops.py'), join(fixtures, 'broken')],
    });
  });

  it('rejects a directory that holds no Python package, naming it', async () => {
    await expect(readFixture('empty')).rejects.toThrow(/no Python package/);
    await expect(readFixture('empty')).rejects.toMatchObject({
      reportedPaths: [join(fixtures, 'empty')],
    });
  });
});
