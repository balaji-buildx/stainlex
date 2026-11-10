import { describe, expect, it } from 'vitest';

import { PythonParameterConvention } from '../enums/python-parameter-convention.enum.js';
import { listSignatureTexts, parseSignature, splitTopLevel } from './python-signature-text.js';

describe('splitTopLevel', () => {
  it('keeps brackets and strings whole, an escaped quote included', () => {
    expect(splitTopLevel('Dict[str, int], Literal["a, b", "c\\", d"], x', ', ')).toEqual([
      'Dict[str, int]',
      'Literal["a, b", "c\\", d"]',
      'x',
    ]);
    expect(splitTopLevel('', ', ')).toEqual([]);
  });
});

describe('parseSignature', () => {
  it('reads the conventions the `/` and `*` markers give', () => {
    const signature = parseSignature(
      'async (a: int, /, b: str = ..., *args: int, c, **rest: str) -> None',
    );

    expect(signature.isAsync).toBe(true);
    expect(signature.returnTypeText).toBe('None');
    expect(
      signature.parameters.map(({ name, convention, positionalIndex, hasDefault }) => [
        name,
        convention,
        positionalIndex,
        hasDefault,
      ]),
    ).toEqual([
      ['a', PythonParameterConvention.positionalOnly, 0, false],
      ['b', PythonParameterConvention.standard, 1, true],
      ['args', PythonParameterConvention.variadicPositional, -1, false],
      ['c', PythonParameterConvention.keywordOnly, -1, false],
      ['rest', PythonParameterConvention.variadicKeyword, -1, false],
    ]);
  });

  it('lists the overloads of an overloaded callable, implementation included', () => {
    expect(listSignatureTexts('((a: int) -> int) & ((a))', true)).toEqual([
      '(a: int) -> int',
      '(a)',
    ]);
    expect(parseSignature('(a)').returnTypeText).toBe('');
  });
});
