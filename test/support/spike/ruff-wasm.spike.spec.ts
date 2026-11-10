import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

import { describe, expect, it } from 'vitest';

/**
 * SPIKE (M4 task 312), throwaway: settles four questions about `@astral-sh/ruff-wasm-nodejs` for the
 * Python target's formatter adapter. Not production code; fold into the adapter or delete in task 325.
 * The shapes below are read from the package's `ruff_wasm.d.ts` and kept loose on purpose.
 */
interface IPosition {
  row: number;
  column: number;
}
interface IEdit {
  content: string | null;
  location: IPosition;
  end_location: IPosition;
}
interface IFix {
  edits: IEdit[];
}
interface IDiagnostic {
  code: string | null;
  fix: IFix | null;
}
interface IRuffFormatOptions {
  'docstring-code-format': boolean;
  'line-ending': string;
}
interface IRuffIsortOptions {
  'length-sort': boolean;
  'length-sort-straight': boolean;
  'combine-as-imports': boolean;
}
interface IRuffLintOptions {
  select: string[];
  isort: IRuffIsortOptions;
}
interface IPackageManifest {
  version: string;
}
interface IRuffOptions {
  'line-length': number;
  format?: IRuffFormatOptions;
  lint?: IRuffLintOptions;
}
interface IWorkspace {
  format(contents: string): string;
  check(contents: string): IDiagnostic[];
}
interface IRuffModule {
  Workspace: new (options: IRuffOptions, positionEncoding: number) => IWorkspace;
  PositionEncoding: { Utf16: number };
}

const requireCjs = createRequire(import.meta.url);
// The one cast: the package is CommonJS and `require` returns `any`, so the module shape is asserted here.
const ruff = requireCjs('@astral-sh/ruff-wasm-nodejs') as IRuffModule;
const PINNED_RUFF_VERSION = '0.17.3';

const formatOptions: IRuffOptions = {
  'line-length': 120,
  format: { 'docstring-code-format': true, 'line-ending': 'lf' },
};
const lintOptions: IRuffOptions = {
  ...formatOptions,
  lint: {
    select: ['I'],
    isort: { 'length-sort': true, 'length-sort-straight': true, 'combine-as-imports': true },
  },
};

const messyCrlf = [
  'import os, sys',
  'from typing import Dict',
  'import json',
  'def f(a,b):',
  '    """Doc.',
  '',
  '    >>> f( 1,2 )',
  '    """',
  `    return {"k":a,   "v":b, "long": "${'x'.repeat(130)}"}`,
  '',
].join('\r\n');
const messyLf = messyCrlf.replaceAll('\r\n', '\n');

/** SHA-256 of the Q4 result as produced on Windows (ruff-wasm-nodejs 0.17.3); the Linux run must match. */
const WINDOWS_RESULT_SHA256 = '26394670f8ddc2e8bb29143e179e74d71abe756ef26c0455f71bc4c3588b6ac2';

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

/** Applies one diagnostic's edits (1-based row/column, LF text) from the last edit to the first. */
function applyEdits(source: string, edits: IEdit[]): string {
  const lines = source.split('\n');
  const offsetOf = (position: IPosition): number =>
    lines.slice(0, position.row - 1).reduce((sum, line) => sum + line.length + 1, 0) +
    position.column -
    1;
  return [...edits]
    .sort((a, b) => offsetOf(b.location) - offsetOf(a.location))
    .reduce(
      (text, edit) =>
        text.slice(0, offsetOf(edit.location)) +
        (edit.content ?? '') +
        text.slice(offsetOf(edit.end_location)),
      source,
    );
}

describe('ruff wasm spike (task 312)', () => {
  it('Q1: format honours line-length 120 and docstring-code-format', () => {
    const out = new ruff.Workspace(formatOptions, ruff.PositionEncoding.Utf16).format(messyLf);
    expect(out).toContain('>>> f(1, 2)');
    expect(out).toContain('def f(a, b):');
    expect(out).toContain('    return {\n        "k": a,');
  });

  it('Q2: options accept format.line-ending = "lf" and it converts CRLF input to LF', () => {
    const out = new ruff.Workspace(formatOptions, ruff.PositionEncoding.Utf16).format(messyCrlf);
    expect(out).not.toContain('\r');
    const auto = new ruff.Workspace({ 'line-length': 120 }, ruff.PositionEncoding.Utf16).format(
      messyCrlf,
    );
    expect(auto).toContain('\r');
  });

  it('Q3: check reports I001 with a fix edit that is returned, not applied; applying it sorts imports', () => {
    const workspace = new ruff.Workspace(lintOptions, ruff.PositionEncoding.Utf16);
    const diagnostics = workspace.check(messyLf);
    const sorting = diagnostics.find((d) => d.code === 'I001');
    expect(sorting?.fix?.edits.length).toBeGreaterThan(0);
    const fixed = applyEdits(messyLf, sorting?.fix?.edits ?? []);
    expect(fixed.startsWith('import os\nimport sys\nimport json\nfrom typing import Dict\n')).toBe(
      true,
    );
    expect(workspace.check(fixed).some((d) => d.code === 'I001')).toBe(false);
  });

  it('Q4: same input gives the same bytes (Windows SHA-256 recorded for the Linux comparison)', () => {
    const workspace = new ruff.Workspace(lintOptions, ruff.PositionEncoding.Utf16);
    const sorting = workspace.check(messyLf).find((d) => d.code === 'I001');
    const result = workspace.format(applyEdits(messyLf, sorting?.fix?.edits ?? []));
    expect(result).not.toContain('\r');
    const installed = (requireCjs('@astral-sh/ruff-wasm-nodejs/package.json') as IPackageManifest)
      .version;
    expect(
      installed,
      'ruff-wasm-nodejs is pinned; a bump is deliberate, see the spike header',
    ).toBe(PINNED_RUFF_VERSION);
    expect(
      sha256(result),
      `Output bytes changed for ruff-wasm-nodejs ${PINNED_RUFF_VERSION}. After a deliberate bump, re-pin ` +
        'WINDOWS_RESULT_SHA256 and PINNED_RUFF_VERSION from a Windows run; on Linux this means a cross-OS ' +
        'difference (task 328 compares Linux against the Windows hash).',
    ).toBe(WINDOWS_RESULT_SHA256);
  });
});
