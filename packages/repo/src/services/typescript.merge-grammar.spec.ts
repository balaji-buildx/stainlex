import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { beforeAll, describe, expect, it } from 'vitest';
import { Language, LANGUAGE_VERSION, MIN_COMPATIBLE_VERSION, Parser } from 'web-tree-sitter';

import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import type { IAstMergeOutcome } from '../interfaces/i-ast-merge-outcome.js';
import { createAstMergeService, file } from './ast-merge-stub.spec-support.js';
import { TypeScriptMergeGrammar } from './typescript.merge-grammar.js';

/** The fixture directory: a generated resource file in its three versions and the merge expected. */
const fixtureDirectory = new URL(
  '../../../../test/fixtures/ast-merge/typescript/',
  import.meta.url,
);

const service = createAstMergeService();
let grammar: TypeScriptMergeGrammar;

beforeAll(async () => {
  grammar = await TypeScriptMergeGrammar.load();
});

/**
 * Reads one version of the fixture.
 *
 * @param name - `base`, `ours`, `theirs` or `expected`.
 * @returns the file's text, as it is on disk.
 */
function readFixture(name: string): Promise<string> {
  return readFile(new URL(`${name}.ts`, fixtureDirectory), 'utf8');
}

/**
 * Merges three versions of `src/widget.ts`.
 *
 * @param base - the previous generated version.
 * @param ours - the integrated version, with the custom code.
 * @param theirs - the new generated version.
 * @param collector - receives `Repo/SemanticMergeApplied`.
 * @returns the verdict and the merged text.
 */
function merge(
  base: string,
  ours: string,
  theirs: string,
  collector = new DiagnosticCollector(diagnosticCatalogue),
): IAstMergeOutcome {
  const request = { path: 'src/widget.ts', target: 'typescript', base, ours, theirs };
  return service.merge(grammar, request, collector);
}

/**
 * Lists a file's declarations as their keys and the text their spans cover.
 *
 * @param source - the file.
 * @returns `key: text` per declaration, containers before their members.
 */
function listSpans(source: string): string[] {
  return grammar
    .listDeclarations(grammar.parse(source))
    .map(({ key, start, end }) => `${key}: ${source.slice(start, end)}`);
}

describe('TypeScriptMergeGrammar: the pinned WASM', () => {
  it('ships tree-sitter-typescript at an ABI web-tree-sitter accepts', async () => {
    await Parser.init();
    const wasmUrl = new URL(
      'tree-sitter-typescript.wasm',
      `file://${createRequire(import.meta.url).resolve('tree-sitter-typescript/package.json')}`,
    );
    const { abiVersion } = await Language.load(await readFile(wasmUrl));
    expect(abiVersion).toBe(14);
    expect(abiVersion).toBeGreaterThanOrEqual(MIN_COMPATIBLE_VERSION);
    expect(abiVersion).toBeLessThanOrEqual(LANGUAGE_VERSION);
  });
});

describe('TypeScriptMergeGrammar: the fixture', () => {
  it('merges a custom method and import with a generated method, import and field, byte for byte', async () => {
    const [base, ours, theirs, expected] = await Promise.all([
      readFixture('base'),
      readFixture('ours'),
      readFixture('theirs'),
      readFixture('expected'),
    ]);
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    expect(merge(base, ours, theirs, collector)).toEqual({
      verdict: AstMergeVerdict.resolved,
      merged: expected,
    });
    expect(collector.list().map(({ message }) => message)).toEqual([
      "The TypeScript AST merge resolved the conflict in 'src/widget.ts' by declaration: " +
        "'../lib/slugify', Widgets, Widgets.list, Widgets.createSlugged, Widgets.retrieve, Widget, " +
        "'../internal/utils'.",
    ]);
  });
});

describe('TypeScriptMergeGrammar: declarations', () => {
  it('indexes spans in UTF-16 code units, so text after an astral character slices whole', () => {
    const source = file(
      '/** 🚀 ünï */',
      'export const rocket = "🚀";',
      '',
      'export function after() {}',
    );
    expect(listSpans(source)).toEqual([
      'variable rocket: /** 🚀 ünï */\nexport const rocket = "🚀";',
      'function after: export function after() {}',
    ]);
  });

  it('groups overload signatures with their implementation, at the top level and in a class', () => {
    const source = file(
      'export function pick(a: string): string;',
      'export function pick(a: number): number;',
      'export function pick(a: unknown): unknown {',
      '  return a;',
      '}',
      '',
      'class Picker {',
      '  pick(a: string): string;',
      '  pick(a: unknown): unknown {',
      '    return a;',
      '  }',
      '}',
    );
    expect(listSpans(source).map((span) => span.split(':')[0])).toEqual([
      'function pick',
      'class Picker',
      'method pick',
    ]);
    expect(listSpans(source)[2]).toBe(
      'method pick: pick(a: string): string;\n  pick(a: unknown): unknown {\n    return a;\n  }',
    );
  });

  it('takes the JSDoc and decorators above a declaration, but not a header set off by a blank line', () => {
    const source = file(
      '// header',
      '',
      '/** Doc. */',
      '@sealed',
      'class Box {',
      '  /** Field. */',
      '  size = 1;',
      '  get value(): number { return 1; }',
      '  set value(next: number) {}',
      '  static make(): Box { return new Box(); }',
      '}',
    );
    expect(listSpans(source)).toEqual([
      expect.stringMatching(/^class Box: \/\*\* Doc\. \*\/\n@sealed\nclass Box \{/u),
      'field size: /** Field. */\n  size = 1;',
      'method get value: get value(): number { return 1; }',
      'method set value: set value(next: number) {}',
      'method static make: static make(): Box { return new Box(); }',
    ]);
  });

  it('keys imports and re-exports by module, type-only apart', () => {
    const source = file(
      "import { a } from './a';",
      "import type { B } from './a';",
      "export { c } from './c';",
      "export * as d from './d';",
    );
    expect(listSpans(source).map((span) => span.split(': ')[0])).toEqual([
      "import './a'",
      "import type './a'",
      "export-from './c'",
      "export-from './d'",
    ]);
  });
});

describe('TypeScriptMergeGrammar: the 3-way merge', () => {
  const base = file(
    "import { a } from './a';",
    '',
    'export class Widgets {',
    '  create(): void {}',
    '}',
    '',
    'export function label(): string {',
    "  return 'generated';",
    '}',
  );

  it('keeps a custom method added in a class beside a generated new method', () => {
    const ours = base.replace('  create(): void {}', '  create(): void {}\n\n  custom(): void {}');
    const theirs = base.replace('  create(): void {}', '  create(): void {}\n  update(): void {}');
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.resolved,
      merged: base.replace(
        '  create(): void {}',
        '  create(): void {}\n  update(): void {}\n\n  custom(): void {}',
      ),
    });
  });

  it('unions the imports each side added', () => {
    const ours = base.replace("from './a';", "from './a';\nimport { custom } from './custom';");
    const theirs = base.replace("from './a';", "from './a';\nimport { b } from './b';");
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.resolved,
      merged: base.replace(
        "from './a';",
        "from './a';\nimport { b } from './b';\nimport { custom } from './custom';",
      ),
    });
  });

  it('leaves a generated rename of a custom-edited function in conflict', () => {
    const ours = base.replace("'generated'", "'custom'");
    const theirs = base.replace('function label()', 'function title()');
    expect(merge(base, ours, theirs)).toEqual({
      verdict: AstMergeVerdict.conflict,
      merged: null,
    });
  });

  /** The base with a second member, so a custom member can go between two generated ones. */
  const twoMembers = base.replace(
    '  create(): void {}',
    '  create(): void {}\n\n  delete(): void {}',
  );

  it.each([
    [
      'before the first member',
      '  create(',
      '  custom(): void {}\n\n  create(',
      AstMergeVerdict.conflict,
    ],
    [
      'between members',
      '  delete(',
      '  custom(): void {}\n\n  delete(',
      AstMergeVerdict.unsafeResult,
    ],
    [
      'after the last member',
      'delete(): void {}',
      'delete(): void {}\n\n  custom(): void {}',
      AstMergeVerdict.unsafeResult,
    ],
  ])(
    'leaves a custom method %s of a class whose header the generator changed to the review (the edge cost)',
    (_place, anchor, withCustom, verdict) => {
      const ours = twoMembers.replace(anchor, withCustom);
      const theirs = twoMembers.replace('class Widgets {', 'class Widgets extends Base {');
      expect(merge(twoMembers, ours, theirs).verdict).toBe(verdict);
    },
  );

  it('leaves a file that does not parse to the conflict review', () => {
    const theirs = base.replace('create(): void {}', 'create(): void {');
    expect(merge(base, base, theirs).verdict).toBe(AstMergeVerdict.inputRejected);
  });
});
