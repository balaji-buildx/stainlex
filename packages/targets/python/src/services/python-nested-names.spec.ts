import { beforeAll, describe, expect, it } from 'vitest';

import type { ISurfaceFixture } from '../interfaces/i-surface-fixture.js';
import {
  anthropicSurface,
  oneBusAwaySurface,
} from '../test-support/python-surface-fixtures.spec-support.js';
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
 * Reads the names a module's `__all__` lists, in its order.
 *
 * @param content - the module's text.
 * @returns the names.
 */
function readAllNames(content: string): string[] {
  const list = /^__all__ = \[([^\]]*)\]/m.exec(content)?.[1] ?? '';
  return [...list.matchAll(/"(\w+)"/g)].map(([, name]) => name ?? '');
}

/**
 * Reads the names a module declares at its top level, classes and type aliases, in its order.
 *
 * @param content - the module's text.
 * @returns the names.
 */
function readDeclaredNames(content: string): string[] {
  return [...content.matchAll(/^(?:class (\w+)\(|(\w+): TypeAlias = )/gm)].map(
    ([, className, aliasName]) => className ?? aliasName ?? '',
  );
}

describe('the names of Python nested classes (M7 parity round 3)', () => {
  let lumaaiFiles: ReadonlyMap<string, string>;
  let oneBusAwayFiles: ReadonlyMap<string, string>;

  beforeAll(async () => {
    const [lumaai, oneBusAway] = await Promise.all([
      buildSurface(lumaaiSurface, false),
      buildSurface(oneBusAwaySurface, false),
    ]);
    lumaaiFiles = lumaai.files ?? new Map();
    oneBusAwayFiles = oneBusAway.files ?? new Map();
  }, 120_000);

  it('lumaai-python-6360134a: types.Generation#assets and #request: under a component root a nested class starts at the property, a union property is an alias of that name and its variants carry it (L types/generation.py:10-39,437-445@6360134)', () => {
    const written = lumaaiFiles.get('src/lumaai/types/generation.py') ?? '';
    const pinned = readPinnedFile(lumaaiSurface, 'types/generation.py');

    const declared = readDeclaredNames(written);

    expect(readAllNames(written).sort()).toEqual(readAllNames(pinned).sort());
    expect([...declared].sort()).toEqual(readDeclaredNames(pinned).sort());
    expect(written).toContain('    assets: Optional[Assets] = None\n');
    expect(written).toContain('    request: Optional[Request] = None\n');
    // An alias follows the classes it names, and precedes the class that holds it.
    expect(declared.indexOf('Request')).toBeGreaterThan(
      declared.indexOf('RequestModifyVideoRequest'),
    );
    expect(declared.indexOf('Request')).toBeLessThan(declared.indexOf('Generation'));
  });

  it('lumaai-python-6360134a: types.GenerationCreateParams#concepts and #keyframes: a params module whose body is a component names its classes from the property, children first (L types/generation_create_params.py:8-18,56-110@6360134)', () => {
    const written = lumaaiFiles.get('src/lumaai/types/generation_create_params.py') ?? '';
    const pinned = readPinnedFile(lumaaiSurface, 'types/generation_create_params.py');

    const declared = readDeclaredNames(written);

    expect(readAllNames(written).sort()).toEqual(readAllNames(pinned).sort());
    expect([...declared].sort()).toEqual(readDeclaredNames(pinned).sort());
    expect(written).toContain('    concepts: Iterable[Concept]\n');
    expect(written).toContain('    keyframes: Keyframes\n');
    expect(declared.indexOf('KeyframesFrame0')).toBeGreaterThan(
      declared.indexOf('KeyframesFrame0ImageReference'),
    );
    expect(declared.indexOf('Keyframes')).toBeGreaterThan(declared.indexOf('KeyframesFrame1'));
  });

  it("onebusaway-python-1.31.0: names a component's nested classes from the property (O types/shared/references.py `Agency`), and an inline root's after the root (O types/trip_detail_retrieve_response.py)", () => {
    for (const path of ['types/shared/references.py', 'types/trip_detail_retrieve_response.py']) {
      const written = oneBusAwayFiles.get(`src/onebusaway/${path}`) ?? '';

      expect(readAllNames(written).sort()).toEqual(
        readAllNames(readPinnedFile(oneBusAwaySurface, path)).sort(),
      );
    }
  });
});
