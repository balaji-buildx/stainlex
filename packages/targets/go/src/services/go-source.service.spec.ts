import { describe, expect, it } from 'vitest';

import { GoSourceService } from './go-source.service.js';
import { UnfilledTemplateSlotException } from '../exceptions/unfilled-template-slot.exception.js';

describe('GoSourceService', () => {
  const goSourceService = new GoSourceService();

  it('pads each column to its widest cell plus one, as gofmt aligns struct fields', () => {
    expect(
      goSourceService.alignColumns(
        [
          ['ID', 'string', '`json:"id"`'],
          ['SizeInBytes', 'int64', '`json:"size_in_bytes"`'],
        ],
        '\t',
      ),
    ).toEqual(['\tID          string `json:"id"`', '\tSizeInBytes int64  `json:"size_in_bytes"`']);
  });

  it('ends a run of a column at a row with no cell after it, as gofmt does', () => {
    expect(
      goSourceService.alignColumns(
        [
          ['A', 'string', '`json:"a"`'],
          ['Longer', 'int64'],
          ['B', 'bool', '`json:"b"`'],
        ],
        '\t',
      ),
    ).toEqual(['\tA      string `json:"a"`', '\tLonger int64', '\tB      bool `json:"b"`']);
  });

  it('writes the standard library, then every other path, each group sorted', () => {
    expect(goSourceService.renderImports(['slices', 'example.invalid/x/option', 'context'])).toBe(
      'import (\n\t"context"\n\t"slices"\n\n\t"example.invalid/x/option"\n)\n\n',
    );
    expect(goSourceService.renderImports([])).toBe('');
  });

  it('sorts each import group again after a module path changes', () => {
    const source = 'package x\n\nimport (\n\t"zz.invalid/a"\n\t"io"\n\n\t"b"\n)\n\nfunc f() {}\n';

    expect(goSourceService.sortImportGroups(source)).toBe(
      'package x\n\nimport (\n\t"io"\n\t"zz.invalid/a"\n\n\t"b"\n)\n\nfunc f() {}\n',
    );
  });

  it('wraps a comment at 80 characters of text, a blank line as a bare marker', () => {
    const words = Array.from({ length: 20 }, () => 'word').join(' ');

    expect(goSourceService.wrapComment(`${words}\n\nEnd.`, '\t')).toEqual([
      `\t// ${Array.from({ length: 16 }, () => 'word').join(' ')}`,
      '\t// word word word word',
      '\t//',
      '\t// End.',
    ]);
  });

  it('fills each slot line with its text, and refuses a slot it has no text for', () => {
    const template = 'switch name {\n\t// stainlex:slot cases\n}\n';

    expect(goSourceService.fillSlots(template, new Map([['cases', '\tcase "a":']]))).toBe(
      'switch name {\n\tcase "a":\n}\n',
    );
    expect(() => goSourceService.fillSlots(template, new Map())).toThrow(
      UnfilledTemplateSlotException,
    );
  });

  it('writes the configured header, then the generated line', () => {
    expect(goSourceService.buildFileHeader('Copyright Acme', '1.2.3')).toBe(
      '// Copyright Acme\n\n// File generated from our OpenAPI spec by stainlex 1.2.3.\n\n',
    );
    expect(goSourceService.buildFileHeader(null, '1.2.3')).toBe(
      '// File generated from our OpenAPI spec by stainlex 1.2.3.\n\n',
    );
  });
});
