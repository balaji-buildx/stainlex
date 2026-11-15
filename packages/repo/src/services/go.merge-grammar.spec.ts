import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { beforeAll, describe, expect, it } from 'vitest';

import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import type { IAstMergeOutcome } from '../interfaces/i-ast-merge-outcome.js';
import { createAstMergeService, file } from './ast-merge-stub.spec-support.js';
import { GoMergeGrammar } from './go.merge-grammar.js';

let grammar: GoMergeGrammar;
const service = createAstMergeService();

beforeAll(async () => {
  grammar = await GoMergeGrammar.load();
});

/**
 * Lists a Go file's declarations as `key = text` lines, so a span is asserted with its key.
 *
 * @param source - the file.
 * @returns one line per declaration, in source order.
 */
function listSpans(source: string): string[] {
  return grammar
    .listDeclarations(grammar.parse(source))
    .map(({ key, start, end }) => `${key} = ${source.slice(start, end)}`);
}

/**
 * Merges three versions of `widget/widget.go` with the Go grammar.
 *
 * @param base - the previous generated version.
 * @param ours - the integrated version.
 * @param theirs - the new generated version.
 * @returns the verdict and the merged text, before gofmt.
 */
function merge(base: string, ours: string, theirs: string): IAstMergeOutcome {
  return service.merge(
    grammar,
    { path: 'widget/widget.go', target: 'go', base, ours, theirs },
    new DiagnosticCollector(diagnosticCatalogue),
  );
}

describe('GoMergeGrammar: declarations', () => {
  it('keys functions by name and methods by receiver type and name', () => {
    const source = file(
      'package widget',
      '',
      'func New() {}',
      '',
      'func (c *Client) Get() {}',
      '',
      'func (b Box[T]) Get() {}',
    );
    expect(listSpans(source)).toEqual([
      'func New = func New() {}',
      'method Client.Get = func (c *Client) Get() {}',
      'method Box.Get = func (b Box[T]) Get() {}',
    ]);
  });

  it('nests import specs, keyed by path, as imports of their declaration', () => {
    const source = file('package widget', '', 'import (', '\t"fmt"', '\tb "strings"', ')');
    const declarations = grammar.listDeclarations(grammar.parse(source));
    expect(declarations.map(({ key }) => key)).toEqual([
      'import',
      'import "fmt"',
      'import "strings"',
    ]);
    expect(declarations.map((declaration) => grammar.isImport(declaration))).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('nests struct fields and interface methods, each with its doc and trailing comment', () => {
    const source = file(
      'package widget',
      '',
      '// Client is documented.',
      'type Client struct { // not a field doc',
      '\t// ID is documented.',
      '\tID string // trailing',
      '',
      '\tA, B int',
      '\t*Embedded',
      '}',
      '',
      'type Shape interface {',
      '\tArea() float64',
      '}',
    );
    expect(listSpans(source)).toEqual([
      `type Client = ${source.slice(source.indexOf('// Client'), source.indexOf('}\n\ntype') + 1)}`,
      'field ID = // ID is documented.\n\tID string // trailing',
      'field A, B = A, B int',
      'field Embedded = *Embedded',
      'type Shape = type Shape interface {\n\tArea() float64\n}',
      'method Area = Area() float64',
    ]);
  });

  it('keeps a const or var block whole, and keys a blank identifier by its text', () => {
    const source = file(
      'package widget',
      '',
      'const (',
      '\tA = iota',
      '\tB',
      ')',
      '',
      'var _ Shape = (*Box)(nil)',
      '',
      'var _ Shape = (*Ring)(nil)',
    );
    expect(listSpans(source)).toEqual([
      'const (A) = const (\n\tA = iota\n\tB\n)',
      'var _ Shape = (*Box)(nil) = var _ Shape = (*Box)(nil)',
      'var _ Shape = (*Ring)(nil) = var _ Shape = (*Ring)(nil)',
    ]);
  });

  it('nests the specs of a parenthesised type declaration', () => {
    const source = file(
      'package widget',
      '',
      'type (',
      '\tID string',
      '\t// Box doc.',
      '\tBox struct{ ID }',
      ')',
    );
    expect(listSpans(source)).toEqual([
      'typeBlock (ID) = type (\n\tID string\n\t// Box doc.\n\tBox struct{ ID }\n)',
      'type ID = ID string',
      'type Box = // Box doc.\n\tBox struct{ ID }',
      'field ID = ID',
    ]);
  });

  it('reports a file that does not parse', () => {
    expect(grammar.parse(file('package widget', '', 'func {')).rootNode.hasError).toBe(true);
  });
});

describe('GoMergeGrammar: through the AST merge', () => {
  const base = file(
    'package widget',
    '',
    'import (',
    '\t"fmt"',
    ')',
    '',
    '// Get gets.',
    'func (c *Client) Get() string { return fmt.Sprint(1) }',
  );

  it('keeps a custom method beside a generated new method, the generated one first', () => {
    const custom = '// Custom is custom. – ünïcode\nfunc (c *Client) Custom() int { return 2 }';
    const generated = 'func (c *Client) List() []string { return nil }';
    const ours = `${base}\n${custom}\n`;
    const theirs = `${base}\n${generated}\n`;
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.resolved,
      merged: `${base}\n${generated}\n\n${custom}\n`,
    });
  });

  it('unions the imports each side added, unsorted until gofmt', () => {
    const ours = base.replace('\t"fmt"\n', '\t"fmt"\n\t"os"\n');
    const theirs = base.replace('\t"fmt"\n', '\t"errors"\n\t"fmt"\n');
    expect(merge(base, ours, theirs).merged).toBe(
      base.replace('\t"fmt"\n', '\t"errors"\n\t"fmt"\n\t"os"\n'),
    );
  });

  it('conflicts on a generated rename of a custom-edited method', () => {
    const ours = base.replace('Sprint(1)', 'Sprint(2)');
    const theirs = base.replace('Get()', 'Fetch()').replace('// Get gets.', '// Fetch gets.');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('rejects a file with two init functions rather than guess', () => {
    const twoInits = `${base}\nfunc init() {}\n\nfunc init() {}\n`;
    expect(merge(twoInits, twoInits, base).verdict).toBe(AstMergeVerdict.inputRejected);
  });
});
