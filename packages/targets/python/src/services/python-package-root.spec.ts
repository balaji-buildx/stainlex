import { describe, expect, it } from 'vitest';

import type { ISurfaceFixture } from '../interfaces/i-surface-fixture.js';
import { anthropicSurface } from '../test-support/python-surface-fixtures.spec-support.js';
import { buildSurface, readPinnedFile } from '../test-support/python-surface.spec-support.js';

/** The lumaai pin (`6360134a`, Stainless-generated) from its fetched, hash-pinned config. */
const lumaaiSurface: ISurfaceFixture = {
  ...anthropicSurface,
  name: 'lumaai',
  referenceDirectory: 'lumaai-python-6360134a',
  configPath: 'test/reference/.cache/lumaai-5834633b-openapi.stainless.yml',
  pythonTargetOverlay: null,
  configInsertions: [],
  packageName: 'lumaai',
};

/**
 * Reads the names a module's `__all__` lists, however it is wrapped.
 *
 * @param content - the module's text.
 * @returns the names, sorted.
 */
function readAllNames(content: string): string[] {
  const list = /^__all__ = \[([^\]]*)\]/m.exec(content)?.[1] ?? '';
  return [...list.matchAll(/"(\w+)"/g)].map(([, name]) => name ?? '').sort();
}

describe('the Python package root (M7 parity round 2)', () => {
  it('lumaai-python-6360134a: lists NoneType and not APIResponse or AsyncAPIResponse in the package root __all__, as L does (L __init__.py:6,11,33-74@6360134; the same in A, H, I, O and lithic)', async () => {
    const { files } = await buildSurface(lumaaiSurface, false);
    const written = files?.get('src/lumaai/__init__.py') ?? '';
    const pinned = readPinnedFile(lumaaiSurface, '__init__.py');

    expect(readAllNames(written)).toEqual(readAllNames(pinned));
    expect(written).toContain('NoneType as NoneType');
    expect(written).toContain(
      'from ._response import APIResponse as APIResponse, AsyncAPIResponse as AsyncAPIResponse',
    );
  });
});
