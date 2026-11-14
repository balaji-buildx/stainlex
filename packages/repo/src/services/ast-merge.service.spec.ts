import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import type { IAstMergeRequest } from '../interfaces/i-ast-merge-request.js';
import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';
import type { ITree, ITreeRoot } from '../interfaces/i-tree.js';
import type { IMergeGrammar } from '../ports/merge-grammar.port.js';
import { AstMergeService } from './ast-merge.service.js';
import { DeclarationMergeService } from './declaration-merge.service.js';
import { MergeOutlineService } from './merge-outline.service.js';
import { MergePlacementService } from './merge-placement.service.js';

/** One merge run: the verdict, the merged text (or `null`) and the diagnostics it raised. */
interface IMergeRun {
  readonly verdict: AstMergeVerdict;
  readonly merged: string | null;
  readonly collector: DiagnosticCollector;
}

/** One non-empty line of a stub file. */
interface IStubLine {
  readonly indent: string;
  readonly word: string;
  readonly name: string;
  readonly start: number;
  readonly end: number;
}

/** A parse of the stub language: the error flag and the declarations, members after their class. */
class StubTree implements ITree {
  constructor(
    readonly rootNode: ITreeRoot,
    readonly declarations: IMergeDeclaration[],
  ) {}
}

/** Reads a stub file line by line, holding the class it is inside. */
class StubParser {
  private readonly declarations: IMergeDeclaration[] = [];
  private members: IMergeDeclaration[] = [];
  private openClass: IStubLine | null = null;
  private memberIndent: string | null = null;
  private hasError = false;

  read(line: IStubLine): void {
    if (this.openClass === null) {
      this.readTopLevel(line);
    } else if (line.word === '}') {
      this.declarations.push(
        declare('class', this.openClass.name, this.openClass.start, line.end),
        ...this.members,
      );
      this.openClass = null;
    } else {
      this.hasError ||= line.word !== 'fn' || (this.memberIndent ?? line.indent) !== line.indent;
      this.memberIndent ??= line.indent;
      this.members.push(declare('fn', line.name, line.start, line.end));
    }
  }

  finish(): StubTree {
    return new StubTree({ hasError: this.hasError || this.openClass !== null }, this.declarations);
  }

  private readTopLevel(line: IStubLine): void {
    this.hasError ||= line.word.startsWith('!');
    if (line.word === 'class') {
      [this.openClass, this.members, this.memberIndent] = [line, [], null];
    } else if (line.word === 'fn' || line.word === 'import') {
      this.declarations.push(declare(line.word, line.name, line.start, line.end));
    }
  }
}

/**
 * A line-based stub language, so the merge core is tested without a WASM grammar:
 * `import x` and `fn x ...` are top-level declarations; `class X {` opens a class whose lines up to
 * `}` are `fn` members, all at one indentation (as in Python); a line starting `!` is a syntax
 * error, as is an unclosed class; any other line is a statement, not a declaration.
 */
class StubGrammar implements IMergeGrammar<StubTree> {
  readonly language = 'Stub';

  parse(source: string): StubTree {
    const parser = new StubParser();
    let lineStart = 0;
    for (const line of source.split('\n')) {
      const text = line.trim();
      const indent = line.slice(0, line.length - line.trimStart().length);
      const [word = '', name = ''] = text.split(' ');
      const start = lineStart + indent.length;
      lineStart += line.length + 1;
      if (text !== '') {
        parser.read({ indent, word, name, start, end: start + text.length });
      }
    }
    return parser.finish();
  }

  listDeclarations(tree: StubTree): IMergeDeclaration[] {
    return tree.declarations;
  }

  isImport(declaration: IMergeDeclaration): boolean {
    return declaration.kind === 'import';
  }
}

/**
 * Builds a stub declaration keyed by kind and name.
 *
 * @param kind - the declaration's kind.
 * @param name - its name.
 * @param start - where it starts.
 * @param end - where it ends.
 * @returns the declaration.
 */
function declare(kind: string, name: string, start: number, end: number): IMergeDeclaration {
  return { key: `${kind} ${name}`, kind, name, start, end };
}

/**
 * Joins lines into a file with a final newline.
 *
 * @param lines - the file's lines.
 * @returns the file's text.
 */
function file(...lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

const grammar = new StubGrammar();
const outlines = new MergeOutlineService();
const service = new AstMergeService(
  outlines,
  new DeclarationMergeService(outlines, new MergePlacementService(outlines)),
);

/**
 * Merges three versions of `src/widget.stub` and keeps the diagnostics.
 *
 * @param base - the previous generated version.
 * @param ours - the integrated version.
 * @param theirs - the new generated version.
 * @returns the verdict, the merged text (or `null`) and the collector.
 */
function merge(base: string, ours: string, theirs: string): IMergeRun {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const request: IAstMergeRequest = { path: 'src/widget.stub', target: 'stub', base, ours, theirs };
  return { ...service.merge(grammar, request, collector), collector };
}

const base = file('import a', '', 'fn alpha 1', '', 'fn beta 1', '', 'run main');

describe('AstMergeService: the 3-way rule per declaration', () => {
  it('takes the side that alone changed a declaration, from either side', () => {
    const ours = file('import a', '', 'fn alpha custom', '', 'fn beta 1', '', 'run main');
    const theirs = file('import a', '', 'fn alpha 1', '', 'fn beta 2', '', 'run main');
    expect(merge(base, ours, theirs).merged).toBe(
      file('import a', '', 'fn alpha custom', '', 'fn beta 2', '', 'run main'),
    );
  });

  it('takes an identical change once', () => {
    const both = file('import a', '', 'fn alpha 2', '', 'fn beta 1', '', 'run main');
    const ours = file('import a', '', 'fn alpha 2', '', 'fn beta custom', '', 'run main');
    expect(merge(base, ours, both).merged).toBe(ours);
  });

  it('leaves a declaration both sides changed differently unresolved', () => {
    const ours = file('import a', '', 'fn alpha custom', '', 'fn beta 1', '', 'run main');
    const theirs = file('import a', '', 'fn alpha 2', '', 'fn beta 1', '', 'run main');
    const { verdict, merged, collector } = merge(base, ours, theirs);
    expect(verdict).toBe(AstMergeVerdict.conflict);
    expect(merged).toBeNull();
    expect(collector.list()).toEqual([]);
  });

  it('treats a whitespace-only change as a change', () => {
    const ours = file('import a', '', 'fn alpha  1', '', 'fn beta 1', '', 'run main');
    const theirs = file('import a', '', 'fn alpha 2', '', 'fn beta 1', '', 'run main');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('deletes a declaration one side deleted and the other left alone, from either side', () => {
    const ours = file('import a', '', 'fn alpha 1', '', 'fn beta custom', '', 'run main');
    const theirs = file('import a', '', 'fn beta 1', '', 'run main');
    expect(merge(base, ours, theirs).merged).toBe(
      file('import a', '', 'fn beta custom', '', 'run main'),
    );
    expect(merge(base, theirs, ours).merged).toBe(
      file('import a', '', 'fn beta custom', '', 'run main'),
    );
  });

  it('leaves a delete-versus-edit unresolved, from either side', () => {
    const edited = file('import a', '', 'fn alpha custom', '', 'fn beta 1', '', 'run main');
    const deleted = file('import a', '', 'fn beta 1', '', 'run main');
    expect(merge(base, edited, deleted).verdict).toBe(AstMergeVerdict.conflict);
    expect(merge(base, deleted, edited).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('drops a declaration both sides deleted', () => {
    const ours = file('import a', '', 'fn beta custom', '', 'run main');
    const theirs = file('import a', '', 'fn beta 1', '', 'run main');
    expect(merge(base, ours, theirs).merged).toBe(ours);
  });

  it('leaves a key both sides added with different text unresolved, and takes an identical one once', () => {
    const ours = file(
      'import a',
      '',
      'fn alpha 1',
      '',
      'fn beta 1',
      '',
      'fn gamma custom',
      '',
      'run main',
    );
    const theirs = file(
      'import a',
      '',
      'fn alpha 1',
      '',
      'fn beta 1',
      '',
      'fn gamma 1',
      '',
      'run main',
    );
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
    const same = file(
      'import a',
      '',
      'fn alpha 2',
      '',
      'fn beta 1',
      '',
      'fn gamma 1',
      '',
      'run main',
    );
    expect(merge(base, same, theirs).merged).toBe(same);
  });

  it('leaves a file with two declarations of one key unresolved', () => {
    const ours = file(
      'import a',
      '',
      'fn alpha 1',
      '',
      'fn alpha 2',
      '',
      'fn beta 1',
      '',
      'run main',
    );
    const theirs = file('import a', '', 'fn alpha 1', '', 'fn beta 2', '', 'run main');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.inputRejected);
  });
});

describe('AstMergeService: placement', () => {
  it("places a declaration only theirs added after its nearest preceding sibling, keeping ours' additions", () => {
    const ours = file(
      'import a',
      '',
      'fn alpha 1',
      '',
      'fn custom 1',
      '',
      'fn beta 1',
      '',
      'run main',
    );
    const theirs = file(
      'import a',
      '',
      'fn alpha 1',
      '',
      'fn added 1',
      '',
      'fn beta 1',
      '',
      'run main',
    );
    expect(merge(base, ours, theirs).merged).toBe(
      file(
        'import a',
        '',
        'fn alpha 1',
        '',
        'fn added 1',
        '',
        'fn custom 1',
        '',
        'fn beta 1',
        '',
        'run main',
      ),
    );
  });

  it('places a declaration theirs added first before the first declaration', () => {
    const noImport = file('fn alpha 1', '', 'run main');
    const ours = file('fn alpha custom', '', 'run main');
    const theirs = file('fn first 1', '', 'fn alpha 1', '', 'run main');
    expect(merge(noImport, ours, theirs).merged).toBe(
      file('fn first 1', '', 'fn alpha custom', '', 'run main'),
    );
  });

  it("follows the order one side changed, applying the other side's edits", () => {
    const ours = file('import a', '', 'fn beta 1', '', 'fn alpha 1', '', 'run main');
    const theirs = file('import a', '', 'fn alpha 2', '', 'fn beta 1', '', 'run main');
    expect(merge(base, ours, theirs).merged).toBe(
      file('import a', '', 'fn beta 1', '', 'fn alpha 2', '', 'run main'),
    );
  });

  it('leaves a file both sides reordered differently unresolved', () => {
    const three = file('fn alpha 1', '', 'fn beta 1', '', 'fn gamma 1');
    const ours = file('fn beta 1', '', 'fn alpha 1', '', 'fn gamma 1');
    const theirs = file('fn alpha 1', '', 'fn gamma 1', '', 'fn beta 1');
    expect(merge(three, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves a declaration added after a statement unresolved when the other side gives the skeleton', () => {
    const withStatement = file('fn alpha 1', '', 'run setup', '', 'fn beta 1');
    const ours = file('fn alpha 1', '', 'run setup', '', 'fn custom 1', '', 'fn beta 1');
    const theirs = file('fn alpha 1', '', 'run setup --flag', '', 'fn beta 1');
    expect(merge(withStatement, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves a declaration added first, before a statement, unresolved when the other side gives the skeleton', () => {
    const withStatement = file('run header', 'run setup', '', 'fn beta 1');
    const ours = file('run header', 'fn custom 1', 'run setup', '', 'fn beta 1');
    const theirs = file('run header', 'run setup --flag', '', 'fn beta 1');
    expect(merge(withStatement, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves a declaration added after a sibling the skeleton deleted unresolved when a statement lies before it', () => {
    const withStatement = file('fn alpha 1', 'run stmt', 'fn gone 1', 'fn beta 1');
    const ours = file('fn alpha 1', 'run stmt', 'fn gone 1', 'fn custom 1', 'fn beta 1');
    const theirs = file('fn alpha 1', 'run stmt --flag', 'fn beta 1');
    expect(merge(withStatement, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves a declaration added first, before a sibling the skeleton deleted and a statement, unresolved', () => {
    const withStatement = file('run header', 'fn gone 1', 'run stmt', 'fn beta 1');
    const ours = file('run header', 'fn custom 1', 'fn gone 1', 'run stmt', 'fn beta 1');
    const theirs = file('run header', 'run stmt --flag', 'fn beta 1');
    expect(merge(withStatement, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves a declaration added after an unchanged statement unresolved when the other side gives the skeleton', () => {
    const withStatement = file('fn alpha 1', 'run stmt', 'fn beta 1', 'run tail');
    const ours = file('fn alpha 1', 'run stmt', 'fn custom 1', 'fn beta 1', 'run tail');
    const theirs = file('fn alpha 1', 'run stmt', 'fn beta 1', 'run tail --flag');
    expect(merge(withStatement, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves a declaration added first, before an unchanged statement, unresolved when the other side gives the skeleton', () => {
    const withStatement = file('run header', 'run stmt', 'fn beta 1', 'run tail');
    const ours = file('run header', 'fn custom 1', 'run stmt', 'fn beta 1', 'run tail');
    const theirs = file('run header', 'run stmt', 'fn beta 1', 'run tail --flag');
    expect(merge(withStatement, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('places a member added after a member the skeleton deleted, with nothing between them', () => {
    const classBase = file('class W {', '  fn a 1', '  fn gone 1', '}');
    const ours = file('class W {', '  fn a 1', '  fn gone 1', '  fn custom 1', '}');
    const theirs = file('class W { x', '  fn a 1', '}');
    expect(merge(classBase, ours, theirs)).toMatchObject({
      verdict: AstMergeVerdict.resolved,
      merged: file('class W { x', '  fn a 1', '  fn custom 1', '}'),
    });
  });

  it('leaves a declaration unresolved when the skeleton added a statement where it would go', () => {
    const plain = file('fn alpha 1', 'fn beta 1');
    const ours = file('fn alpha 1', 'run setup', 'fn beta 1');
    const theirs = file('fn alpha 1', 'fn added 1', 'fn beta 1');
    expect(merge(plain, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
    expect(merge(plain, theirs, ours).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('places a declaration added before a trailing statement the skeleton left alone', () => {
    const trailing = file('fn alpha 1', '', 'run main');
    const ours = file('fn alpha custom', '', 'run main');
    const theirs = file('fn alpha 1', '', 'fn added 1', '', 'run main');
    expect(merge(trailing, ours, theirs).merged).toBe(
      file('fn alpha custom', '', 'fn added 1', '', 'run main'),
    );
  });
});

describe('AstMergeService: imports', () => {
  it('unions the imports both sides added', () => {
    const ours = file(
      'import a',
      'import custom',
      '',
      'fn alpha 1',
      '',
      'fn beta 1',
      '',
      'run main',
    );
    const theirs = file('import a', 'import b', '', 'fn alpha 1', '', 'fn beta 1', '', 'run main');
    expect(merge(base, ours, theirs).merged).toBe(
      file(
        'import a',
        'import b',
        'import custom',
        '',
        'fn alpha 1',
        '',
        'fn beta 1',
        '',
        'run main',
      ),
    );
  });

  it("does not count a reorder of the imports as a change, keeping ours' order", () => {
    const twoImports = file('import a', 'import b', '', 'fn alpha 1');
    const ours = file('import b', 'import a', 'import custom', '', 'fn alpha 1');
    const theirs = file('import a', 'import b', '', 'fn alpha 2');
    expect(merge(twoImports, ours, theirs).merged).toBe(
      file('import b', 'import a', 'import custom', '', 'fn alpha 2'),
    );
  });

  it('drops an import theirs removed and ours left alone', () => {
    const twoImports = file('import a', 'import b', '', 'fn alpha 1');
    const ours = file('import a', 'import b', '', 'fn alpha custom');
    const theirs = file('import a', '', 'fn alpha 1');
    expect(merge(twoImports, ours, theirs).merged).toBe(file('import a', '', 'fn alpha custom'));
  });

  it('leaves an import ours moved across a statement unresolved when theirs gives the skeleton', () => {
    const withSetup = file('run header', 'import a', 'run setup', 'fn alpha 1');
    const ours = file('run header', 'run setup', 'import a', 'fn alpha 1');
    const theirs = file('run header', 'import a', 'run setup --flag', 'fn alpha 1');
    expect(merge(withSetup, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves an import reorder by ours unresolved, never reverted, when theirs gives the skeleton', () => {
    const withSetup = file('run header', 'import a', 'import b', 'run setup', 'fn alpha 1');
    const ours = file('run header', 'import b', 'import a', 'run setup', 'fn alpha 1');
    const theirs = file('run header', 'import a', 'import b', 'run setup --flag', 'fn alpha 1');
    expect(merge(withSetup, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('takes an import theirs added when theirs gives the skeleton', () => {
    const withSetup = file('import a', 'run setup', 'fn alpha 1');
    const ours = file('import a', 'run setup', 'fn alpha custom');
    const theirs = file('import a', 'import b', 'run setup --flag', 'fn alpha 1');
    expect(merge(withSetup, ours, theirs).merged).toBe(
      file('import a', 'import b', 'run setup --flag', 'fn alpha custom'),
    );
  });
});

describe('AstMergeService: class members', () => {
  const classBase = file('class Widget {', '  fn label 1', '  fn size 1', '}', '', 'run main');

  it('merges members inside a class both sides changed', () => {
    const ours = file(
      'class Widget {',
      '  fn label 1',
      '  fn custom 1',
      '  fn size 1',
      '}',
      '',
      'run main',
    );
    const theirs = file(
      'class Widget {',
      '  fn label 2',
      '  fn size 1',
      '  fn added 1',
      '}',
      '',
      'run main',
    );
    expect(merge(classBase, ours, theirs).merged).toBe(
      file(
        'class Widget {',
        '  fn label 2',
        '  fn custom 1',
        '  fn size 1',
        '  fn added 1',
        '}',
        '',
        'run main',
      ),
    );
  });

  it('leaves a member both sides changed differently unresolved', () => {
    const ours = file('class Widget {', '  fn label custom', '  fn size 1', '}', '', 'run main');
    const theirs = file('class Widget {', '  fn label 2', '  fn size 1', '}', '', 'run main');
    expect(merge(classBase, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves a class whose own text both sides changed unresolved', () => {
    const ours = file('class Widget { custom', '  fn label 1', '  fn size 1', '}', '', 'run main');
    const theirs = file('class Widget { base', '  fn label 1', '  fn size 2', '}', '', 'run main');
    expect(merge(classBase, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('keeps the whitespace before a merged class from the side that alone changed it', () => {
    const ours = file(
      'class Widget {',
      '  fn label 1',
      '  fn custom 1',
      '  fn size 1',
      '}',
      '',
      'run main',
    );
    const theirs = file('', 'class Widget {', '  fn label 2', '  fn size 1', '}', '', 'run main');
    expect(merge(classBase, ours, theirs).merged).toBe(
      file(
        '',
        'class Widget {',
        '  fn label 2',
        '  fn custom 1',
        '  fn size 1',
        '}',
        '',
        'run main',
      ),
    );
  });
});

describe('AstMergeService: text outside declarations', () => {
  it('takes a statement change from the side that alone made it', () => {
    const ours = file('import a', '', 'fn alpha custom', '', 'fn beta 1', '', 'run main');
    const theirs = file('import a', '', 'fn alpha 1', '', 'fn beta 1', '', 'run main --flag');
    expect(merge(base, ours, theirs).merged).toBe(
      file('import a', '', 'fn alpha custom', '', 'fn beta 1', '', 'run main --flag'),
    );
  });

  it('leaves statements both sides changed differently unresolved', () => {
    const ours = file('import a', '', 'fn alpha 1', '', 'fn beta 1', '', 'run custom');
    const theirs = file('import a', '', 'fn alpha 1', '', 'fn beta 2', '', 'run main --flag');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });

  it('leaves a statement one side moved across a declaration unresolved when the other side moved it too', () => {
    const ours = file('import a', '', 'run main', '', 'fn alpha 1', '', 'fn beta 1');
    const theirs = file('import a', '', 'fn alpha 1', '', 'run main', '', 'fn beta 1');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.conflict);
  });
});

describe('AstMergeService: the safety rule', () => {
  it('leaves the file unresolved when a version does not parse', () => {
    const ours = file(
      'import a',
      '',
      'fn alpha custom',
      '',
      '! broken',
      '',
      'fn beta 1',
      '',
      'run main',
    );
    const theirs = file('import a', '', 'fn alpha 1', '', 'fn beta 2', '', 'run main');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.inputRejected);
  });

  it('falls back when the spliced result re-parses with an ERROR', () => {
    const classBase = file('class Widget {', '  fn label 1', '}');
    const ours = file('class Widget {', '  fn label 1', '  fn custom 1', '}');
    const theirs = file('class Widget {', '    fn label 2', '}');
    const { verdict, merged, collector } = merge(classBase, ours, theirs);
    expect(verdict).toBe(AstMergeVerdict.unsafeResult);
    expect(merged).toBeNull();
    expect(collector.list()).toEqual([]);
  });
});

describe('AstMergeService: Repo/SemanticMergeApplied', () => {
  it('names the file and the declarations a resolved merge settled', () => {
    const classBase = file('import a', '', 'class Widget {', '  fn label 1', '}');
    const ours = file('import a', '', 'class Widget {', '  fn label 1', '  fn custom 1', '}');
    const theirs = file('import a', 'import b', '', 'class Widget {', '  fn label 2', '}');
    const { merged, collector } = merge(classBase, ours, theirs);
    expect(merged).toBe(
      file('import a', 'import b', '', 'class Widget {', '  fn label 2', '  fn custom 1', '}'),
    );
    expect(collector.list()).toEqual([
      {
        code: 'Repo/SemanticMergeApplied',
        severity: 'note',
        message:
          "The Stub AST merge resolved the conflict in 'src/widget.stub' by declaration: " +
          'Widget, Widget.label, Widget.custom, b.',
        location: { spec: null, config: null, surface: null },
        target: 'stub',
        fix: null,
      },
    ]);
  });

  it('says so when only text outside declarations was merged', () => {
    const generated = file('import a', '', 'fn alpha 1', '', 'fn beta 1', '', 'run main --flag');
    const { merged, collector } = merge(base, base, generated);
    expect(merged).toBe(generated);
    expect(collector.list().map((diagnostic) => diagnostic.message)).toEqual([
      "The Stub AST merge resolved the conflict in 'src/widget.stub' in its text outside declarations.",
    ]);
  });
});
