import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

import { ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService } from '../../../../core/src/services/env.service.js';
import { ToolchainService } from '../../../../core/src/services/toolchain.service.js';
import { listUnformattedGoFiles } from '../../../../../test/support/gofmt-check.mjs';
import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';
import { GoValueKeyword } from '../enums/go-value-keyword.enum.js';
import type { IGoSourceFile } from '../interfaces/i-go-source-file.js';
import type { IGoStructFieldDeclaration } from '../interfaces/i-go-struct-field-declaration.js';
import type { IGoValueEntry } from '../interfaces/i-go-value-entry.js';

import { GoSourceRenderer } from './go-source-renderer.service.js';
import { GoSourceService } from './go-source.service.js';

const toolchain = new ToolchainService(new EnvService());
const execFileText = promisify(execFile);
const renderer = new GoSourceRenderer(new GoSourceService());

/** A struct field with nothing but a name and a type; each case overrides what it exercises. */
function field(
  name: string,
  type: string,
  overrides: Partial<IGoStructFieldDeclaration> = {},
): IGoStructFieldDeclaration {
  return {
    name,
    type,
    tag: null,
    comment: null,
    description: null,
    blankLineBefore: false,
    ...overrides,
  };
}

/** A value entry with nothing but a name; each case overrides what it exercises. */
function entry(name: string, overrides: Partial<IGoValueEntry> = {}): IGoValueEntry {
  return {
    name,
    type: null,
    value: null,
    comment: null,
    description: null,
    blankLineBefore: false,
    ...overrides,
  };
}

/** A file of one package holding the given declarations. */
function fileOf(declarations: readonly string[], imports: readonly string[] = []): string {
  const source: IGoSourceFile = { packageName: 'sdk', imports, declarations };
  return renderer.renderFile(source);
}

/** A struct named `Card` with the given fields. */
function cardOf(fields: readonly IGoStructFieldDeclaration[]): string {
  return fileOf([renderer.renderStruct({ name: 'Card', description: null, fields })]);
}

/** A `const` or `var` block with the given entries. */
function blockOf(
  keyword: GoValueKeyword,
  entries: readonly IGoValueEntry[],
  description: string | null = null,
): string {
  return fileOf([renderer.renderValueBlock({ keyword, description, entries })]);
}

const goldens: ReadonlyArray<readonly [string, () => string]> = [
  [
    'imports: standard library first, then others, each sorted, one blank line between',
    (): string =>
      fileOf(
        [renderer.renderStruct({ name: 'Empty', description: null, fields: [] })],
        ['github.com/z/pkg', 'net/http', 'github.com/a/pkg/internal', 'encoding/json', 'fmt'],
      ),
  ],
  [
    'imports: a standard-library-only list is a single group',
    (): string => fileOf(['type Empty struct {\n}'], ['strings', 'context']),
  ],
  [
    'struct: names, types and tags in aligned columns, with a doc comment',
    (): string =>
      fileOf([
        renderer.renderStruct({
          name: 'Card',
          description: 'Card is a payment card.',
          fields: [
            field('ID', 'string', { tag: '`json:"id"`' }),
            field('SizeInBytes', 'int64', { tag: '`json:"size_in_bytes"`' }),
            field('Active', 'bool', { tag: '`json:"active"`' }),
          ],
        }),
      ]),
  ],
  [
    'struct: a field with no tag ends the tag run',
    (): string =>
      cardOf([
        field('A', 'string', { tag: '`json:"a"`' }),
        field('Longer', 'int64'),
        field('B', 'bool', { tag: '`json:"b"`' }),
        field('CCCC', 'float64', { tag: '`json:"c"`' }),
      ]),
  ],
  [
    'struct: trailing comments align, with and without a tag',
    (): string =>
      cardOf([
        field('LongerName', 'int', { tag: '`json:"b"`', comment: 'first' }),
        field('C', 'bool', { comment: 'second' }),
        field('D', 'int'),
        field('Eeeeeee', 'string', { tag: '`json:"e"`', comment: 'fifth' }),
      ]),
  ],
  [
    'struct: a blank line resets every column',
    (): string =>
      cardOf([
        field('A', 'string', { tag: '`json:"a"`' }),
        field('Bbbbbbbb', 'int', { tag: '`json:"b"`' }),
        field('G', 'string', { tag: '`json:"g"`', blankLineBefore: true }),
        field('Hhh', 'int', { tag: '`json:"h"`' }),
      ]),
  ],
  [
    'struct: a doc comment line resets every column',
    (): string =>
      cardOf([
        field('A', 'string', { tag: '`json:"a"`' }),
        field('LongerName', 'int', { tag: '`json:"b"`', description: 'LongerName is long.' }),
        field('C', 'bool', { tag: '`json:"c"`' }),
      ]),
  ],
  [
    'struct: a multi-line field aligns its name with the run before it and ends the run',
    (): string =>
      cardOf([
        field('LongerName', 'int', { tag: '`json:"b"`' }),
        field('D', 'int'),
        field('Inner', 'struct {\n\tX int\n}', { tag: '`json:"inner"`' }),
        field('E', 'int', { tag: '`json:"e"`' }),
        field('FFFFFFFF', 'int', { tag: '`json:"f"`' }),
      ]),
  ],
  [
    'const: a typed run keeps the type column and aligns the values',
    (): string =>
      blockOf(
        GoValueKeyword.const,
        [
          entry('StatusActive', { type: 'Status', value: '"active"' }),
          entry('StatusDeleted', { type: 'Status', value: '"deleted"' }),
          entry('StatusPending', { type: 'Status', value: '"pending"' }),
        ],
        'Statuses.',
      ),
  ],
  [
    'const: an untyped entry among typed ones keeps an empty type cell; a bare entry ends the run',
    (): string =>
      blockOf(GoValueKeyword.const, [
        entry('A', { type: 'int', value: '1' }),
        entry('BBBB', { value: '2', comment: 'two' }),
        entry('C', { value: '3' }),
        entry('D'),
        entry('E', { type: 'int', value: '5' }),
        entry('Fffffff', { value: 'iota' }),
      ]),
  ],
  [
    'var: untyped values align without a type column, and a blank line resets',
    (): string =>
      blockOf(GoValueKeyword.var, [
        entry('a', { value: '1' }),
        entry('bbb', { type: 'string', value: '"x"' }),
        entry('c', { value: '2', blankLineBefore: true }),
        entry('dd', { value: '3', comment: 'three' }),
        entry('ee', { type: 'int' }),
      ]),
  ],
  [
    'const: untyped valued entries with comments align the comments, and a doc comment resets',
    (): string =>
      blockOf(GoValueKeyword.const, [
        entry('A', { value: '1', comment: 'one' }),
        entry('Bbbbbb', { value: '22', comment: 'two' }),
        entry('C', { value: '3', description: 'C is three.', comment: 'three' }),
        entry('Dd', { value: '4', comment: 'four' }),
      ]),
  ],
];

describe('GoSourceRenderer', () => {
  let root: string;
  let gofmt: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-renderer-'));
    const executableSuffix = process.platform === 'win32' ? '.exe' : '';
    gofmt = join(dirname(toolchain.resolve(ToolchainKind.go)), `gofmt${executableSuffix}`);
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each(goldens)(
    'golden: %s',
    async (_name, render) => {
      const source = render();
      writeFileSync(join(root, 'golden.go'), source);

      expect(listUnformattedGoFiles(toolchain, root)).toEqual([]);
      const gofmtRun = execFileText(gofmt, ['-s'], { encoding: 'utf8' });
      gofmtRun.child.stdin?.end(source);
      expect(source).toBe((await gofmtRun).stdout);
      expect(source.endsWith('\n')).toBe(true);
      expect(source.endsWith('\n\n')).toBe(false);
    },
    goColdBuildTimeoutMs,
  );

  it('indents with tabs and never leaves a trailing space', () => {
    const source = renderer.renderStruct({
      name: 'Card',
      description: null,
      fields: [field('A', 'string', { tag: '`json:"a"`' }), field('Bb', 'int')],
    });

    expect(source).toBe('type Card struct {\n\tA  string `json:"a"`\n\tBb int\n}');
    expect(source).not.toMatch(/ \n/);
  });
});
