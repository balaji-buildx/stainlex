import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../packages/core/src/index.js';

import { listUnformattedGoFiles } from './gofmt-check.mts';

const canonicalGo = 'package sdk\n\nfunc Answer() int {\n\treturn 42\n}\n';
const misindentedGo = 'package sdk\n\nfunc Answer() int {\n        return 42\n}\n';

describe('listUnformattedGoFiles', () => {
  let root: string;
  const toolchain = new ToolchainService(new EnvService());

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-gofmt-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('lists a mis-indented Go file by its relative POSIX path', () => {
    mkdirSync(join(root, 'sub'));
    writeFileSync(join(root, 'sub', 'bad.go'), misindentedGo);
    writeFileSync(join(root, 'good.go'), canonicalGo);

    expect(listUnformattedGoFiles(toolchain, root)).toEqual(['sub/bad.go']);
  });

  it('lists nothing for a canonical tree', () => {
    writeFileSync(join(root, 'good.go'), canonicalGo);

    expect(listUnformattedGoFiles(toolchain, root)).toEqual([]);
  });
});
