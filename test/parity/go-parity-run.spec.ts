import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { carryGoModuleRequirements, goParityTarget } from './go-parity-run.js';
import { overlayCustomCode } from './typescript-parity-run.js';

describe('the Go parity route', () => {
  let root = '';

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-parity-go-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("lays the baseline's hand-written lib/ over the new Go SDK, as adopt keeps custom code (P5)", () => {
    const baseline = join(root, 'baseline');
    const head = join(root, 'head');
    const files: Readonly<Record<string, string>> = {
      'baseline/lib/cp.go': 'package lib\n',
      'baseline/lib/cp_test.go': 'package lib\n',
      'baseline/instance.go': 'package hypeman\n// baseline\n',
      'head/instance.go': 'package hypeman\n// head\n',
    };
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }

    const overlay = overlayCustomCode(baseline, head, goParityTarget.customCodeDirectories);

    expect(overlay).toEqual({
      directories: ['lib'],
      laidFiles: ['lib/cp.go', 'lib/cp_test.go'],
      collidingFiles: [],
    });
    expect(readFileSync(join(head, 'lib/cp.go'), 'utf8')).toBe('package lib\n');
    expect(readFileSync(join(head, 'instance.go'), 'utf8')).toBe('package hypeman\n// head\n');
  });

  it("carries the baseline go.mod's requirements and replace the new go.mod lacks, never its own pins", async () => {
    const baseline = join(root, 'baseline');
    const head = join(root, 'head');
    mkdirSync(baseline, { recursive: true });
    mkdirSync(head, { recursive: true });
    writeFileSync(
      join(baseline, 'go.mod'),
      [
        'module example.com/sdk',
        '',
        'go 1.24.0',
        '',
        'require (',
        '\texample.com/custom v1.2.0',
        '\texample.com/shared v1.0.0',
        ')',
        '',
        'require example.com/transitive v0.3.0 // indirect',
        '',
        'replace example.com/transitive v0.3.0 => example.com/transitive v0.4.0',
        '',
      ].join('\n'),
    );
    const headModule = 'module example.com/sdk\n\ngo 1.22\n\nrequire example.com/shared v1.1.0\n';
    writeFileSync(join(head, 'go.mod'), headModule);

    const carried = await carryGoModuleRequirements(baseline, head);

    expect(carried).toEqual([
      '-require=example.com/custom@v1.2.0',
      '-require=example.com/transitive@v0.3.0',
      '-replace=example.com/transitive@v0.3.0=example.com/transitive@v0.4.0',
    ]);
    const edited = readFileSync(join(head, 'go.mod'), 'utf8');
    expect(edited).toContain('example.com/shared v1.1.0');
    expect(edited).toContain('example.com/custom v1.2.0');
    expect(edited).toContain(
      'replace example.com/transitive v0.3.0 => example.com/transitive v0.4.0',
    );
  });

  it('leaves the new go.mod untouched when the baseline requires nothing it lacks', async () => {
    const baseline = join(root, 'baseline');
    const head = join(root, 'head');
    const goModule = 'module example.com/sdk\n\ngo 1.22\n\nrequire example.com/shared v1.1.0\n';
    for (const directory of [baseline, head]) {
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, 'go.mod'), goModule);
    }

    expect(await carryGoModuleRequirements(baseline, head)).toEqual([]);
    expect(readFileSync(join(head, 'go.mod'), 'utf8')).toBe(goModule);
  });
});
