import type { ISpecLocation } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import type { IBundledSpec } from '../interfaces/i-bundled-spec.js';
import type { IPointerPositionIndex } from '../interfaces/i-pointer-position-index.js';
import { OriginMappedPositionIndexService } from './origin-mapped-position-index.service.js';

/**
 * A position index that knows every pointer it is given, each on its own line.
 *
 * @param file - the file every location names.
 * @param jsonPointers - the pointers the file holds.
 * @returns the index.
 */
function indexOf(file: string, jsonPointers: readonly string[]): IPointerPositionIndex {
  return {
    positionOf: (jsonPointer: string): ISpecLocation | null => {
      const line = jsonPointers.indexOf(jsonPointer) + 1;
      return line === 0 ? null : { file, line, column: 1, jsonPointer };
    },
    configOriginOf: () => null,
  };
}

const bundled: IBundledSpec = {
  data: {},
  sourceFiles: [],
  origins: [
    { pointerPrefix: '', file: 'root.yaml', sourcePointer: '' },
    { pointerPrefix: '/components/schemas/Card', file: 'card.yaml', sourcePointer: '/Card' },
  ],
  positionsByFile: new Map([
    ['root.yaml', indexOf('root.yaml', ['', '/components/schemas/CardHolder'])],
    ['card.yaml', indexOf('card.yaml', ['/Card', '/Card/properties/brand'])],
  ]),
};
const positions = new OriginMappedPositionIndexService().build(bundled);

describe('OriginMappedPositionIndexService', () => {
  it('resolves the longest matching prefix in that file’s own index', () => {
    expect(positions.positionOf('/components/schemas/Card/properties/brand')).toEqual({
      file: 'card.yaml',
      line: 2,
      column: 1,
      jsonPointer: '/Card/properties/brand',
    });
    expect(positions.positionOf('/components/schemas/Card')?.jsonPointer).toBe('/Card');
  });

  it('matches a prefix on a segment boundary only', () => {
    expect(positions.positionOf('/components/schemas/CardHolder')?.file).toBe('root.yaml');
  });

  it('returns null for a pointer no file holds, and no config origin before transforms', () => {
    expect(positions.positionOf('/components/schemas/Card/nope')).toBeNull();
    expect(positions.configOriginOf('/components/schemas/Card')).toBeNull();
  });
});
