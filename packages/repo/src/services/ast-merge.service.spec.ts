import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import type { IAstMergeRequest } from '../interfaces/i-ast-merge-request.js';
import { createAstMergeService, file, StubGrammar } from './ast-merge-stub.spec-support.js';

/** One merge run: the verdict, the merged text (or `null`) and the diagnostics it raised. */
interface IMergeRun {
  readonly verdict: AstMergeVerdict;
  readonly merged: string | null;
  readonly collector: DiagnosticCollector;
}

const grammar = new StubGrammar();
const service = createAstMergeService();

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
    const classBase = file('class W {', '  fn a 1', '  fn gone 1', '  fn b 1', '}');
    const ours = file('class W {', '  fn a 1', '  fn gone 1', '  fn custom 1', '  fn b 1', '}');
    const theirs = file('class W {', '  fn a 2', '  fn b 1', '}');
    expect(merge(classBase, ours, theirs)).toMatchObject({
      verdict: AstMergeVerdict.resolved,
      merged: file('class W {', '  fn a 2', '  fn custom 1', '  fn b 1', '}'),
    });
  });

  it("refuses a member added beside a container's edge when the other side changed the header", () => {
    const classBase = file('class W {', '  fn a 1', '  fn gone 1', '}');
    const ours = file('class W {', '  fn a 1', '  fn gone 1', '  fn custom 1', '}');
    const theirs = file('class W { x', '  fn a 1', '}');
    expect(merge(classBase, ours, theirs).verdict).toBe(AstMergeVerdict.unsafeResult);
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

describe('AstMergeService: position relative to statements (re-review R1, R2 and fuzz finds)', () => {
  it.each([
    {
      name: 'R1: the skeleton hoists the anchor above a statement',
      base: ['fn p 1', 'run s', 'fn q 1', 'fn r 1'],
      ours: ['fn p 1', 'run s', 'fn q 1', 'fn custom 1', 'fn r 1'],
      theirs: ['fn q 1', 'fn p 1', 'run s', 'fn r 1'],
      verdict: AstMergeVerdict.unsafeResult,
    },
    {
      name: 'R1b: the skeleton moves a statement across both neighbours',
      base: ['fn r 1', 'fn b 1', 'fn p 1', 'run s'],
      ours: ['fn r 1', 'fn b 1', 'fn custom 1', 'fn p 1', 'run s'],
      theirs: ['fn r 1', 'run s', 'fn b 1', 'fn p 1'],
      verdict: AstMergeVerdict.unsafeResult,
    },
    {
      name: 'R2: ours moves an import below a statement and theirs has the same import sequence',
      base: ['run h', 'import a', 'run s', 'import b', 'fn z 1'],
      ours: ['run h', 'import b', 'run s', 'import a', 'fn z 1'],
      theirs: ['run h', 'import b', 'import a', 'run s', 'fn z 1'],
      verdict: AstMergeVerdict.unsafeResult,
    },
    {
      name: 'fuzz 1: the skeleton moves a statement above an import anchor',
      base: ['fn r 1', 'import b', 'fn p 1', 'run s'],
      ours: ['fn r 1', 'import b', 'fn custom 1', 'fn p 1', 'run s'],
      theirs: ['fn r 1', 'run s', 'import b', 'fn p 1'],
      verdict: AstMergeVerdict.unsafeResult,
    },
    {
      name: 'fuzz 2: the skeleton hoists an import anchor above a statement',
      base: ['import c', 'run t', 'import b', 'fn q 1'],
      ours: ['import c', 'run t', 'import b', 'fn custom 1', 'fn q 1'],
      theirs: ['import b', 'import c', 'fn gen 1', 'run t', 'fn q 1'],
      verdict: AstMergeVerdict.unsafeResult,
    },
    {
      name: 'fuzz 3: the skeleton moves a statement below the anchor of an added import',
      base: ['import c', 'run t', 'fn p 1', 'fn r 1'],
      ours: ['import c', 'run t', 'fn p 1', 'import z', 'fn r 9'],
      theirs: ['fn p 9', 'fn r 1', 'import c', 'run t'],
      verdict: AstMergeVerdict.unsafeResult,
    },
    {
      name: 'fuzz 4: the skeleton moves a statement to the end, past an added import',
      base: ['run s', 'fn p 1', 'import b', 'fn q 1'],
      ours: ['run s', 'fn p 1', 'import b', 'import z'],
      theirs: ['fn p 1', 'import b', 'fn q 1', 'run s'],
      verdict: AstMergeVerdict.unsafeResult,
    },
  ])('leaves it unresolved: $name', (scenario) => {
    const { verdict, merged } = merge(
      file(...scenario.base),
      file(...scenario.ours),
      file(...scenario.theirs),
    );
    expect(verdict).toBe(scenario.verdict);
    expect(merged).toBeNull();
  });

  it.each([
    {
      name: 'H1: the skeleton moves a class-body statement from the header gap to the footer gap',
      base: ['class W {', '  run attr', '  fn a 1', '  fn b 1', '}'],
      ours: ['class W {', '  run attr', '  fn a 1', '  fn custom 1', '  fn b 1', '}'],
      theirs: ['class W {', '  fn a 1', '  fn b 1', '  run attr', '}'],
      verdict: AstMergeVerdict.unsafeResult,
    },
    {
      name: 'H1, front: a member added first, with the statement moved to the footer gap',
      base: ['class W {', '  run attr', '  fn a 1', '}'],
      ours: ['class W {', '  run attr', '  fn custom 1', '  fn a 1', '}'],
      theirs: ['class W {', '  fn a 1', '  run attr', '}'],
      verdict: AstMergeVerdict.conflict,
    },
    {
      name: 'H1, reversed: the skeleton moves a class-body statement from the footer gap to the header gap',
      base: ['class W {', '  fn a 1', '  fn b 1', '  run attr', '}'],
      ours: ['class W {', '  fn a 1', '  fn custom 1', '  fn b 1', '  run attr', '}'],
      theirs: ['class W {', '  run attr', '  fn a 1', '  fn b 1', '}'],
      verdict: AstMergeVerdict.unsafeResult,
    },
  ])('leaves it unresolved: $name', (scenario) => {
    const { verdict, merged } = merge(
      file(...scenario.base),
      file(...scenario.ours),
      file(...scenario.theirs),
    );
    expect(verdict).toBe(scenario.verdict);
    expect(merged).toBeNull();
  });

  it('keeps a class-body statement in the header gap where neither side moved it', () => {
    const classBase = file('class W {', '  run attr', '  fn a 1', '  fn b 1', '}');
    const ours = file('class W {', '  run attr', '  fn a 1', '  fn custom 1', '  fn b 1', '}');
    const theirs = file('class W {', '  run attr', '  fn a 2', '  fn b 1', '}');
    expect(merge(classBase, ours, theirs).merged).toBe(
      file('class W {', '  run attr', '  fn a 2', '  fn custom 1', '  fn b 1', '}'),
    );
  });

  it('refuses a file that holds a NUL character', () => {
    const ours = file('import a', '', 'fn alpha custom\u0000', '', 'fn beta 1', '', 'run main');
    const theirs = file('import a', '', 'fn alpha 1', '', 'fn beta 2', '', 'run main');
    expect(merge(base, ours, theirs).verdict).toBe(AstMergeVerdict.inputRejected);
  });
});

describe('AstMergeService: order among declarations (560-C1)', () => {
  it.each([
    {
      name: 'a subclass added after its anchor, with the base class moved below that anchor',
      base: ['class Base {', '}', 'class Other {', '}', 'class Z {', '}'],
      ours: ['class Base {', '}', 'class Other {', '}', 'class Mine {', '}', 'class Z {', '}'],
      theirs: ['class Other {', '}', 'class Base {', '}', 'class Z {', '}'],
    },
    {
      name: 'a rebinding added after its anchor, with the rebound declaration moved below it',
      base: ['fn foo 1', '', 'fn a 1', '', 'fn z 1'],
      ours: ['fn foo 1', '', 'fn a 1', '', 'fn rebind 1', '', 'fn z 1'],
      theirs: ['fn a 1', '', 'fn foo 1', '', 'fn z 1'],
    },
    {
      name: 'a class-body alias added after its anchor, with the aliased member moved below it',
      base: ['class W {', '  fn base 1', '  fn other 1', '  fn z 1', '}'],
      ours: ['class W {', '  fn base 1', '  fn other 1', '  fn alias 1', '  fn z 1', '}'],
      theirs: ['class W {', '  fn other 1', '  fn base 1', '  fn z 1', '}'],
    },
  ])('leaves it unresolved: $name', (scenario) => {
    const { verdict, merged } = merge(
      file(...scenario.base),
      file(...scenario.ours),
      file(...scenario.theirs),
    );
    expect(verdict).toBe(AstMergeVerdict.unsafeResult);
    expect(merged).toBeNull();
  });

  it('follows a reorder by the generator alone', () => {
    const three = file('fn base 1', '', 'fn other 1', '', 'fn z 1');
    const theirs = file('fn other 1', '', 'fn base 1', '', 'fn z 1');
    expect(merge(three, three, theirs).merged).toBe(theirs);
  });

  it('follows a reorder by the generator when the custom edit is of a shared declaration', () => {
    const three = file('fn base 1', '', 'fn other 1', '', 'fn z 1');
    const ours = file('fn base custom', '', 'fn other 1', '', 'fn z 1');
    const theirs = file('fn other 1', '', 'fn base 1', '', 'fn z 1');
    expect(merge(three, ours, theirs).merged).toBe(
      file('fn other 1', '', 'fn base custom', '', 'fn z 1'),
    );
  });

  it('treats two imports as a set when the skeleton reorders the imports past an added one', () => {
    const imports = file('import a', 'import b', '', 'fn y 1', '', 'fn z 1');
    const ours = file('import a', 'import b', 'import c', '', 'fn y 1', '', 'fn z 1');
    const theirs = file('import b', 'import a', '', 'fn z 1', '', 'fn y 1');
    expect(merge(imports, ours, theirs).merged).toBe(
      file('import b', 'import c', 'import a', '', 'fn z 1', '', 'fn y 1'),
    );
  });

  it('places a custom addition whose order the reorder leaves intact', () => {
    const three = file('fn base 1', '', 'fn other 1', '', 'fn z 1');
    const ours = file('fn base 1', '', 'fn other 1', '', 'fn z 1', '', 'fn custom 1');
    const theirs = file('fn other 1', '', 'fn base 1', '', 'fn z 1');
    expect(merge(three, ours, theirs).merged).toBe(
      file('fn other 1', '', 'fn base 1', '', 'fn z 1', '', 'fn custom 1'),
    );
  });
});
