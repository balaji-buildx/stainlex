import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { ReferenceEntryKind } from '../enums/reference-entry-kind.enum.js';
import type { IReferenceBoundary } from '../interfaces/i-reference-boundary.js';
import type { IReferenceFileSystem } from '../ports/reference-file-system.port.js';
import { ReferenceBoundaryService } from './reference-boundary.service.js';

const isWindows = process.platform === 'win32';
const repository = isWindows ? 'c:\\repo' : '/repo';
const boundary: IReferenceBoundary = {
  directory: repository,
  lexicalDirectory: repository,
  isRepository: true,
};

/** A file system of named links that records every call, and fails on `realPath`. */
class StubFileSystem implements IReferenceFileSystem {
  readonly calls: string[] = [];

  constructor(
    private readonly links: ReadonlyMap<string, string>,
    private readonly missing: readonly string[] = [],
  ) {}

  exists(): boolean {
    return true;
  }

  realPath(path: string): string {
    this.calls.push(`realPath ${path}`);
    throw new Error('realPath must not be called while judging a $ref');
  }

  classify(path: string): ReferenceEntryKind {
    this.calls.push(`classify ${path}`);
    if (this.links.has(path)) {
      return ReferenceEntryKind.link;
    }
    return this.missing.includes(path) ? ReferenceEntryKind.missing : ReferenceEntryKind.other;
  }

  readLink(path: string): string {
    this.calls.push(`readLink ${path}`);
    return this.links.get(path) ?? '';
  }
}

/** Joins stub paths with the platform's separator. */
function inRepository(...parts: string[]): string {
  return [repository, ...parts].join(isWindows ? '\\' : '/');
}

describe('ReferenceBoundaryService link walk (D51)', () => {
  const scratchDirectory = realpathSync.native(
    mkdtempSync(join(tmpdir(), 'stainlex-reference-links-')),
  );

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  it.runIf(isWindows).each([
    ['a UNC share', '\\\\host\\share'],
    ['a UNC share with mixed separators', '\\\\host/share\\x'],
    ['an extended-length UNC path', '\\\\?\\UNC\\host\\share'],
    ['an extended-length drive path outside', '\\\\?\\D:\\elsewhere'],
    ['a device path', '\\\\.\\pipe\\x'],
    ['another drive', 'D:\\elsewhere'],
    ['a rooted path with no drive', '\\elsewhere'],
  ])('refuses a committed junction to %s without calling realPath', (_kind, linkTarget) => {
    const fileSystem = new StubFileSystem(new Map([[inRepository('shared'), linkTarget]]));

    const isInside = new ReferenceBoundaryService(fileSystem).contains(
      boundary,
      inRepository('shared', 'types.yml'),
    );

    expect(isInside).toBe(false);
    expect(fileSystem.calls.some((call) => call.startsWith('realPath'))).toBe(false);
    expect(fileSystem.calls).not.toContain(`classify ${inRepository('shared', 'types.yml')}`);
  });

  it('refuses a link whose relative target climbs out of the boundary', () => {
    const fileSystem = new StubFileSystem(new Map([[inRepository('a'), '../../outside']]));

    expect(
      new ReferenceBoundaryService(fileSystem).contains(boundary, inRepository('a', 'x.yml')),
    ).toBe(false);
  });

  it('walks .. physically through a link, so a link that climbs more than it descended is refused', () => {
    const fileSystem = new StubFileSystem(
      new Map([
        [inRepository('a'), 'sub/deep'],
        [inRepository('b'), 'a/../..'],
        [inRepository('c'), 'a/../../..'],
      ]),
    );
    const service = new ReferenceBoundaryService(fileSystem);

    expect(service.contains(boundary, inRepository('b', 'x.yml'))).toBe(true);
    expect(service.contains(boundary, inRepository('c', 'x.yml'))).toBe(false);
  });

  it('follows an absolute link target spelled through the lexical alias of the boundary', () => {
    const alias: IReferenceBoundary = {
      directory: repository,
      lexicalDirectory: isWindows ? 'c:\\alias' : '/alias',
      isRepository: true,
    };
    const fileSystem = new StubFileSystem(
      new Map([[inRepository('l'), isWindows ? 'c:\\alias\\sub' : '/alias/sub']]),
    );
    const service = new ReferenceBoundaryService(fileSystem);

    expect(service.contains(alias, inRepository('l', 'x.yml'))).toBe(true);
  });

  it.runIf(isWindows)('refuses a drive-relative link target', () => {
    const fileSystem = new StubFileSystem(new Map([[inRepository('l'), 'c:foo']]));

    expect(
      new ReferenceBoundaryService(fileSystem).contains(boundary, inRepository('l', 'x.yml')),
    ).toBe(false);
  });

  it('refuses a chain of links that loops', () => {
    const fileSystem = new StubFileSystem(
      new Map([
        [inRepository('a'), 'b'],
        [inRepository('b'), 'a'],
      ]),
    );

    expect(
      new ReferenceBoundaryService(fileSystem).contains(boundary, inRepository('a', 'x.yml')),
    ).toBe(false);
  });

  it('follows a link whose target stays inside, a hop at a time, and judges a missing tail', () => {
    const fileSystem = new StubFileSystem(new Map([[inRepository('a'), 'sub']]), [
      inRepository('sub', 'nothing.yml'),
    ]);
    const service = new ReferenceBoundaryService(fileSystem);

    expect(service.contains(boundary, inRepository('a', 'x.yml'))).toBe(true);
    expect(service.contains(boundary, inRepository('a', 'nothing.yml'))).toBe(true);
  });

  it('refuses an absolute link target that climbs with .. even if it ends inside', () => {
    const target = inRepository('a', '..', 'b');
    const fileSystem = new StubFileSystem(new Map([[inRepository('l'), target]]));

    expect(
      new ReferenceBoundaryService(fileSystem).contains(boundary, inRepository('l', 'x.yml')),
    ).toBe(false);
  });

  it.runIf(isWindows).each([
    ['a mixed-separator escape', `${repository}/..\\outside\\x.yml`],
    ['a device path', '\\\\.\\C:\\x.yml'],
    ['an extended-length drive path', '\\\\?\\C:\\outside\\x.yml'],
    ['a UNC path', '\\\\host\\share\\x.yml'],
  ])('refuses %s lexically, with no file system call', (_kind, path) => {
    const fileSystem = new StubFileSystem(new Map());

    expect(new ReferenceBoundaryService(fileSystem).contains(boundary, path)).toBe(false);
    expect(fileSystem.calls).toEqual([]);
  });

  it('resolves a local junction or symlink inside the repository', (context) => {
    mkdirSync(join(scratchDirectory, 'repo', 'real'), { recursive: true });
    writeFileSync(join(scratchDirectory, 'repo', 'real', 'types.yml'), 'Shared: {}\n');
    writeFileSync(join(scratchDirectory, 'repo', '.git'), 'gitdir: elsewhere\n');
    try {
      symlinkSync(
        join(scratchDirectory, 'repo', 'real'),
        join(scratchDirectory, 'repo', 'alias'),
        'junction',
      );
      symlinkSync(scratchDirectory, join(scratchDirectory, 'repo', 'escape'), 'junction');
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EPERM') {
        context.skip();
      }
      throw error;
    }
    const service = new ReferenceBoundaryService();
    const realBoundary = service.findBoundary(join(scratchDirectory, 'repo', 'openapi.yml'));

    expect(
      service.contains(realBoundary, join(scratchDirectory, 'repo', 'alias', 'types.yml')),
    ).toBe(true);
    expect(
      service.contains(realBoundary, join(scratchDirectory, 'repo', 'escape', 'repo', 'real')),
    ).toBe(false);
  });
});
