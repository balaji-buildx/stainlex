import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { pythonBaselineTests } from '../constants/baseline-test-layouts.constant.js';
import { writeTextFiles } from './baseline-check.spec-support.js';
import { readBaselineTestFiles, toScratchRelativePath } from './baseline-test-files.js';

describe('readBaselineTestFiles', () => {
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-baseline-files-spec-'));

  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('takes the Python tests together with the support files they import, and nothing else', async () => {
    writeTextFiles(directory, {
      'tests/__init__.py': '',
      'tests/conftest.py': '',
      'tests/utils.py': '',
      'tests/test_client.py': '',
      'tests/api_resources/__init__.py': '',
      'tests/api_resources/test_messages.py': '',
      'tests/api_resources/notes.txt': '',
      'tests/test_other.py': '',
      'src/sdk/_client.py': '',
    });

    const files = await readBaselineTestFiles(directory, pythonBaselineTests);

    expect(files.map((file) => file.path)).toEqual([
      'tests/__init__.py',
      'tests/api_resources/__init__.py',
      'tests/api_resources/test_messages.py',
      'tests/conftest.py',
      'tests/test_client.py',
      'tests/utils.py',
    ]);
  });
});

describe('toScratchRelativePath', () => {
  it('lumaai-python-6360134a: reads a path pyright prints with a lower-case drive letter as scratch-relative (parity round 1, M7)', () => {
    expect(
      toScratchRelativePath(
        'c:\\Users\\dev\\Temp\\stainlex-baseline-check-a1\\tests\\test_client.py',
        'C:\\Users\\dev\\Temp\\stainlex-baseline-check-a1',
      ),
    ).toBe('tests/test_client.py');
  });
});
