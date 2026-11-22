import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { beforeAll, describe, expect, it } from 'vitest';
import { Language, LANGUAGE_VERSION, MIN_COMPATIBLE_VERSION, Parser } from 'web-tree-sitter';

import { mergeGrammarSources } from '../constants/merge-grammar-sources.constant.js';
import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import type { IAstMergeOutcome } from '../interfaces/i-ast-merge-outcome.js';
import type { IAstMergeRequest } from '../interfaces/i-ast-merge-request.js';
import { createAstMergeService, file } from './ast-merge-stub.spec-support.js';
import { PythonMergeGrammar } from './python.merge-grammar.js';

/** One fixture case's three versions and the merge it must produce byte for byte. */
interface IPythonFixture {
  readonly base: string;
  readonly ours: string;
  readonly theirs: string;
  readonly expected: string;
}

const service = createAstMergeService();
let grammar: PythonMergeGrammar;

beforeAll(async () => {
  grammar = await PythonMergeGrammar.load();
});

/**
 * Merges three versions of `src/acme/widgets.py`.
 *
 * @param base - the previous generated version.
 * @param ours - the integrated version.
 * @param theirs - the new generated version.
 * @returns the verdict and the merged text.
 */
function merge(base: string, ours: string, theirs: string): IAstMergeOutcome {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const request: IAstMergeRequest = {
    path: 'src/acme/widgets.py',
    target: 'python',
    base,
    ours,
    theirs,
  };
  return service.merge(grammar, request, collector);
}

/**
 * Reads one case of `test/fixtures/ast-merge/python/`.
 *
 * @param name - the case's folder.
 * @returns its four files.
 */
async function readFixture(name: string): Promise<IPythonFixture> {
  const [base, ours, theirs, expected] = await Promise.all(
    ['base', 'ours', 'theirs', 'expected'].map(async (version) =>
      readFile(
        new URL(`../../../../test/fixtures/ast-merge/python/${name}/${version}`, import.meta.url),
        'utf8',
      ),
    ),
  );
  return { base: base ?? '', ours: ours ?? '', theirs: theirs ?? '', expected: expected ?? '' };
}

/**
 * Lists a file's declaration keys with their text, as the grammar spans them.
 *
 * @param source - the file's text.
 * @returns `key: text` per declaration, in the grammar's order.
 */
function listSpans(source: string): string[] {
  return grammar
    .listDeclarations(grammar.parse(source))
    .map(
      (declaration) => `${declaration.key}: ${source.slice(declaration.start, declaration.end)}`,
    );
}

describe('PythonMergeGrammar: the pinned WASM', () => {
  it('ships tree-sitter-python at an ABI web-tree-sitter accepts', async () => {
    await Parser.init();
    const wasmUrl = new URL(
      'tree-sitter-python.wasm',
      `file://${createRequire(import.meta.url).resolve('tree-sitter-python/package.json')}`,
    );
    const { abiVersion } = await Language.load(await readFile(wasmUrl));
    expect(abiVersion).toBe(15);
    expect(abiVersion).toBeGreaterThanOrEqual(MIN_COMPATIBLE_VERSION);
    expect(abiVersion).toBeLessThanOrEqual(LANGUAGE_VERSION);
  });
});

describe('PythonMergeGrammar: declarations', () => {
  it('loads the pinned WASM and keys imports by what they import from', () => {
    const source = file(
      'from __future__ import annotations',
      'import os, sys as s',
      'from .a import (b, c)  # noqa: F401',
      'from . import x',
    );
    expect(listSpans(source)).toEqual([
      'from __future__: from __future__ import annotations',
      'import os, sys as s: import os, sys as s',
      'from .a: from .a import (b, c)  # noqa: F401',
      'from .: from . import x',
    ]);
    expect(grammar.listDeclarations(grammar.parse(source)).every((d) => grammar.isImport(d))).toBe(
      true,
    );
  });

  it('spans decorators and the comments above, groups same-named functions, nests members', () => {
    const source = file(
      '# lead é 🚀',
      '@dataclass',
      'class W(B):',
      '    """Doc."""',
      '',
      '    id: str',
      '    """The id."""',
      '    @property',
      '    def x(self): ...',
      '    @x.setter',
      '    def x(self, v): ...',
      '',
      '# not attached',
      '',
      'y = 2  # trail',
      'if TYPE_CHECKING:',
      '    z = 1',
    );
    expect(listSpans(source)).toEqual([
      `class W: ${source.slice(0, source.indexOf('\n\n# not'))}`,
      'docstring __doc__: """Doc."""',
      'variable id: id: str\n    """The id."""',
      'function x: @property\n    def x(self): ...\n    @x.setter\n    def x(self, v): ...',
      'variable y: y = 2  # trail',
    ]);
  });

  it('reads a list of plain strings in __all__ as a set of members, and anything else as a variable', () => {
    expect(listSpans(file('__all__ = [', '    "a",', '    "b"', ']'))).toEqual([
      'exports __all__: __all__ = [\n    "a",\n    "b"\n]',
      'export "a": "a",',
      'export "b": "b"',
    ]);
    expect(listSpans(file('__all__ = ["a", "b" "c"]'))).toEqual([
      'variable __all__: __all__ = ["a", "b" "c"]',
    ]);
  });

  it('reports a file that does not parse', () => {
    expect(grammar.parse(file('def broken(:')).rootNode.hasError).toBe(true);
  });
});

describe('PythonMergeGrammar: the AST merge over Python', () => {
  it.each(['resource-class', 'overloads', 'exports'])(
    'merges the %s fixture to its expected output byte for byte',
    async (name) => {
      const { base, ours, theirs, expected } = await readFixture(name);
      expect(merge(base, ours, theirs)).toEqual({
        verdict: AstMergeVerdict.resolved,
        merged: expected,
      });
    },
  );

  it('leaves two sides adding different names to one from-import line in conflict', () => {
    const base = file('from .types import A', '', 'x = 1');
    const ours = file('from .types import A, Custom', '', 'x = 1');
    const theirs = file('from .types import A, B', '', 'x = 1');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves a generated rename of a custom-edited function in conflict', () => {
    const base = file('def fetch():', '    return 1');
    const ours = file('def fetch():', '    return 2  # custom');
    const theirs = file('def retrieve():', '    return 1');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('never joins two strings of a one-line __all__ into one', () => {
    const base = file('__all__ = ["a", "b"]');
    const ours = file('__all__ = ["a", "b", "custom"]');
    const theirs = file('__all__ = ["a", "b", "c"]');
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.unsafeResult,
      merged: null,
    });
  });

  it('leaves a file that does not parse for the review', () => {
    const base = file('x = 1');
    expect(merge(base, file('x = (1'), file('x = 2')).verdict).toBe(AstMergeVerdict.inputRejected);
  });

  it('refuses a custom method beside a class header the generator changed (re-review N-a)', () => {
    const base = file('class W(Base):', '    def a(self): ...');
    const ours = file('class W(Base):', '    def custom(self): ...', '', '    def a(self): ...');
    const theirs = file('class W(Base, Mixin):', '    def a(self): ...');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('refuses a custom method after the members of a class whose header the generator changed', () => {
    const base = file('class W(Base):', '    def a(self): ...');
    const ours = file('class W(Base):', '    def a(self): ...', '', '    def custom(self): ...');
    const theirs = file('@dataclass', 'class W(Base, Mixin):', '    def a(self): ...');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.unsafeResult);
  });

  it('merges a custom method into a class whose docstring the generator changed', () => {
    const base = file('class W(Base):', '    """Old."""', '', '    id: str');
    const ours = file(
      'class W(Base):',
      '    """Old."""',
      '',
      '    id: str',
      '',
      '    def custom(self): ...',
    );
    const theirs = file('class W(Base):', '    """New."""', '', '    id: str', '    name: str');
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.resolved,
      merged: file(
        'class W(Base):',
        '    """New."""',
        '',
        '    id: str',
        '    name: str',
        '',
        '    def custom(self): ...',
      ),
    });
  });
});

/**
 * Builds a multi-line `__all__` with one string per line, each with its trailing comma.
 *
 * @param names - the exported names, in order.
 * @returns the file's text.
 */
function exportsFile(...names: string[]): string {
  return file('__all__ = [', ...names.map((name) => `    "${name}",`), ']');
}

describe('PythonMergeGrammar: __all__ as a set-valued declaration', () => {
  it('keeps a custom export the generator did not remove, and drops the one it removed', () => {
    expect(merge(exportsFile('a', 'b'), exportsFile('a', 'b', 'custom'), exportsFile('a'))).toEqual(
      {
        verdict: AstMergeVerdict.resolved,
        merged: exportsFile('a', 'custom'),
      },
    );
  });

  it('keeps a custom export where it was placed, beside a generated addition', () => {
    expect(
      merge(exportsFile('a', 'b'), exportsFile('a', 'custom', 'b'), exportsFile('a', 'b', 'c')),
    ).toEqual({ verdict: AstMergeVerdict.resolved, merged: exportsFile('a', 'custom', 'b', 'c') });
  });

  it('takes an export both sides added once', () => {
    expect(merge(exportsFile('a'), exportsFile('a', 'x'), exportsFile('a', 'x'))).toEqual({
      verdict: AstMergeVerdict.resolved,
      merged: exportsFile('a', 'x'),
    });
  });

  it('leaves for the review a reorder that moves a member next to an anchor that was last in the base', () => {
    const base = exportsFile('a', 'b');
    expect(merge(base, exportsFile('a', 'b', 'custom'), exportsFile('b', 'a')).verdict).toBe(
      AstMergeVerdict.conflict,
    );
  });

  it('refuses a generated reorder that would carry a custom export past a shared member (560-C1)', () => {
    expect(
      merge(
        exportsFile('a', 'b', 'z'),
        exportsFile('a', 'b', 'custom', 'z'),
        exportsFile('b', 'a', 'z'),
      ),
    ).toEqual({ verdict: AstMergeVerdict.unsafeResult, merged: null });
  });
});

describe('PythonMergeGrammar: scopes the grammar handles specially', () => {
  it('merges a custom method into a nested class beside a generated method of the outer class', () => {
    const base = file(
      'class O:',
      '    class I:',
      '        def a(self): ...',
      '    def b(self): ...',
    );
    const ours = file(
      'class O:',
      '    class I:',
      '        def a(self): ...',
      '        def mine(self): ...',
      '    def b(self): ...',
    );
    const theirs = file(
      'class O:',
      '    class I:',
      '        def a(self): ...',
      '    def b(self): ...',
      '    def c(self): ...',
    );
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.resolved,
      merged: file(
        'class O:',
        '    class I:',
        '        def a(self): ...',
        '        def mine(self): ...',
        '    def b(self): ...',
        '    def c(self): ...',
      ),
    });
  });

  it('refuses a custom function beside an if TYPE_CHECKING block the generator changed', () => {
    const head = ['from typing import TYPE_CHECKING', 'if TYPE_CHECKING:', '    from .a import A'];
    const base = file(...head, '', 'def x(): ...');
    const ours = file(...head, '', 'def mine(): ...', '', 'def x(): ...');
    const theirs = file(...head, '    from .b import B', '', 'def x(): ...');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('rejects a file with two same-named functions that are not adjacent, whose keys collide', () => {
    const base = file('def f(): ...', '', 'x = 1');
    const ours = file('def f(): ...', '', 'x = 1', '', 'def f(): return 2');
    const theirs = file('def f(): ...', '', 'x = 2');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.inputRejected);
  });
});

describe('PythonMergeGrammar: a generated reorder never carries custom code past what it uses (560-C1)', () => {
  it('refuses a custom subclass the reorder would place above its base class', () => {
    const base = file('class Base: ...', '', 'class Other: ...', '', 'class Z: ...');
    const ours = file(
      'class Base: ...',
      '',
      'class Other: ...',
      '',
      'class Mine(Base): ...',
      '',
      'class Z: ...',
    );
    const theirs = file('class Other: ...', '', 'class Base: ...', '', 'class Z: ...');
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.unsafeResult,
      merged: null,
    });
  });

  it('refuses a custom rebinding the reorder would place above the function it wraps', () => {
    const base = file('def foo(): ...', '', 'def a(): ...', '', 'def z(): ...');
    const ours = file(
      'def foo(): ...',
      '',
      'def a(): ...',
      '',
      'foo = wrap(foo)',
      '',
      'def z(): ...',
    );
    const theirs = file('def a(): ...', '', 'def foo(): ...', '', 'def z(): ...');
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.unsafeResult,
      merged: null,
    });
  });

  it('refuses a custom class-body alias the reorder would place above the method it names', () => {
    const base = file(
      'class W:',
      '    def base(self): ...',
      '    def other(self): ...',
      '    def z(self): ...',
    );
    const ours = file(
      'class W:',
      '    def base(self): ...',
      '    def other(self): ...',
      '    alias = base',
      '    def z(self): ...',
    );
    const theirs = file(
      'class W:',
      '    def other(self): ...',
      '    def base(self): ...',
      '    def z(self): ...',
    );
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.unsafeResult,
      merged: null,
    });
  });
});

describe('PythonMergeGrammar: imports keyed by module', () => {
  it('rejects a file with two from-import lines of one module, whose keys collide', () => {
    const base = file('from .t import A', 'x = 1');
    const ours = file('from .t import A', 'from .t import C', 'x = 1');
    const theirs = file('from .t import A', 'x = 2');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.inputRejected);
  });
});

describe('PythonMergeGrammar: registration', () => {
  it('is the grammar the AST merge loads for a .py file', async () => {
    const source = mergeGrammarSources.find((entry) => entry.extensions.includes('.py'));
    expect((await source?.load())?.language).toBe('Python');
  });
});
