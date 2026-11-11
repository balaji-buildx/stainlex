import { describe, expect, it } from 'vitest';

import { SurfaceDifferenceAspect } from './enums/surface-difference-aspect.enum.js';
import type { ISurfaceDifference } from './interfaces/i-surface-difference.js';
import { listUndeclaredComponentCopies } from './undeclared-component-copies.ts';

/** Builds one difference row. */
function toRow(
  symbol: string,
  aspect: SurfaceDifferenceAspect,
  reference: string | null,
  generated: string | null,
): ISurfaceDifference {
  return { symbol, aspect, reference, generated, module: null };
}

/** The generated-only copy exports the holders below name. */
const copyExports = ['P.Message', 'P.BashTool', 'P.WebTool', 'P.ToolWeb'].map((symbol) =>
  toRow(symbol, SurfaceDifferenceAspect.export, null, 'interface'),
);

/** `ToolUnion`, a reference-only type alias: the one config-only name a whole union may stand for. */
const toolUnionAlias = toRow('ToolUnion', SurfaceDifferenceAspect.export, 'typeAlias', null);

/** The names only the real config declares. */
const configOnlyNames = new Set(['MessageParam', 'ToolBash', 'ToolWeb', 'ToolUnion']);

/**
 * Lists the copy roots and holders of the copy exports and one holder row.
 *
 * @param reference - the holder's reference text.
 * @param generated - the holder's generated text.
 * @returns the roots and the holders, each sorted.
 */
function listCopies(reference: string, generated: string): string[][] {
  const holder = toRow('P#m', SurfaceDifferenceAspect.memberType, reference, generated);
  const { roots, holders } = listUndeclaredComponentCopies(
    [...copyExports, toolUnionAlias, holder],
    configOnlyNames,
  );
  return [[...roots].sort(), [...holders]];
}

describe('listUndeclaredComponentCopies (ruling OM-11, Task 492)', () => {
  it('finds a copy the generated side names where the reference names a config-only type', () => {
    expect(listCopies('Array<MessageParam>', 'Array<P.Message>')).toEqual([['P.Message'], ['P#m']]);
  });

  it('pairs a union of copies with the union the real config names once, and with the same members listed', () => {
    expect(listCopies('Array<ToolUnion>', 'Array<P.BashTool | P.WebTool | Shared>')).toEqual([
      ['P.BashTool', 'P.WebTool'],
      ['P#m'],
    ]);
    expect(
      listCopies('Array<Shared | ToolBash | ToolWeb>', 'Array<P.BashTool | P.WebTool | Shared>'),
    ).toEqual([['P.BashTool', 'P.WebTool'], ['P#m']]);
  });

  it('finds nothing when anything else differs, or the reference names a type the derived config could declare', () => {
    expect(listCopies('Array<MessageParam> | string', 'Array<P.Message>')).toEqual([[], []]);
    expect(listCopies('Array<Message>', 'Array<P.Message>')).toEqual([[], []]);
    expect(listCopies('Array<MessageParam>', 'Array<OtherParam>')).toEqual([[], []]);
  });

  it('pairs a copy with the reference name of the same component, and lists members in any order', () => {
    expect(listCopies('Array<ToolBash | ToolWeb>', 'Array<P.ToolWeb | P.BashTool>')).toEqual([
      ['P.BashTool', 'P.ToolWeb'],
      ['P#m'],
    ]);
  });

  it('does not align a union with a dropped, an added or a swapped variant (review I1)', () => {
    const generatedTools = 'Array<P.BashTool | Shared>';

    expect(listCopies('Array<Shared | ToolBash | ToolWeb>', generatedTools)).toEqual([[], []]);
    expect(listCopies('Array<Shared | ToolBash>', 'Array<P.BashTool | Shared | Extra>')).toEqual([
      [],
      [],
    ]);
    expect(listCopies('Array<Foo | ToolBash>', 'Array<P.BashTool | Bar>')).toEqual([[], []]);
  });

  it('collapses a union only for a reference-only type alias, never for a config-only interface (review R2)', () => {
    expect(listCopies('Array<MessageParam>', 'Array<P.Message | Extra>')).toEqual([[], []]);
  });
});
