import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

import type {
  IVendorEdit,
  IVendoredFile,
  IVendorManifest,
} from './interfaces/vendor-manifest.interface.ts';
import { requireGoToolchainCache } from './seed-go-modules.mjs';
import {
  applyVendorEdits,
  hashVendoredContent,
  planGoJsonVendor,
  renderVendoredGoJson,
} from './vendor-go-json.mjs';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));

/**
 * Reads a file as the runtime files service does: LF line endings.
 *
 * @param path - the file.
 * @returns its text.
 */
function readNormalised(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

describe('applyVendorEdits', () => {
  const edit: IVendorEdit = {
    file: 'a.go',
    anchor: 'x',
    replacement: 'y',
    occurrences: 1,
  };

  it('replaces each anchor the number of times it is declared to occur', () => {
    expect(applyVendorEdits('a.go', 'x x', [{ ...edit, occurrences: 2 }])).toBe('y y');
    expect(applyVendorEdits('b.go', 'x', [edit])).toBe('x');
  });

  it('fails, naming the file and anchor, when an anchor occurs another number of times', () => {
    expect(() => applyVendorEdits('a.go', 'x x', [edit])).toThrow(/a\.go.*occurs 2 times, not 1/su);
    expect(() => applyVendorEdits('a.go', 'z', [edit])).toThrow(/a\.go.*occurs 0 times, not 1/su);
  });
});

describe('the vendored encoding/json (M5 task 447)', () => {
  let manifest: IVendorManifest;
  let rendered: IVendoredFile[];
  const plan = planGoJsonVendor(repositoryRoot);

  beforeAll(() => {
    requireGoToolchainCache(repositoryRoot);
    manifest = JSON.parse(readNormalised(plan.manifestPath)) as IVendorManifest;
    rendered = renderVendoredGoJson(repositoryRoot);
  });

  it('vendors from the Go 1.24.0 toolchain module', () => {
    expect(manifest.source).toBe('golang.org/toolchain@v0.0.1-go1.24.0 src/encoding/json');
  });

  it('records the seeded source hash of every vendored file', () => {
    for (const file of manifest.files) {
      const source = readNormalised(join(plan.moduleDirectory, file.sourcePath));
      expect(hashVendoredContent(source), file.path).toBe(file.sourceSha256);
    }
  });

  it('records the hash of every vendored file as committed', () => {
    for (const file of manifest.files) {
      const shipped = readNormalised(join(plan.targetDirectory, file.path));
      expect(hashVendoredContent(shipped), file.path).toBe(file.sha256);
    }
  });

  it('reproduces the committed files and manifest from the seed', () => {
    for (const file of rendered) {
      expect(readNormalised(join(plan.targetDirectory, file.path)), file.path).toBe(file.content);
    }
    expect(manifest.files).toEqual(
      rendered.map(({ path, sourcePath, sourceSha256, sha256 }) => ({
        path,
        sourcePath,
        sourceSha256,
        sha256,
      })),
    );
  });

  it("ships Go's own LICENSE unchanged beside the Go source", () => {
    const license = manifest.files.find(({ path }) => path === 'LICENSE');
    expect(license?.sha256).toBe(license?.sourceSha256);
  });
});
