import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { goParityTarget } from './go-parity-run.js';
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
});
