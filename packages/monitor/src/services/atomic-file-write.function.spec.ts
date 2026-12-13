import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { writeFileAtomically } from './atomic-file-write.function.js';

describe('writeFileAtomically', () => {
  it('creates the directory and writes the chunks whole, leaving no temporary file', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'atomic-write-'));
    await writeFileAtomically(join(directory, 'a', 'file.txt'), ['one ', 'two\n']);

    expect(readdirSync(join(directory, 'a'))).toEqual(['file.txt']);
    expect(readFileSync(join(directory, 'a', 'file.txt'), 'utf8')).toBe('one two\n');
  });

  it('rejects and removes the temporary file when the rename fails', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'atomic-write-'));
    mkdirSync(join(directory, 'file.txt'));

    await expect(writeFileAtomically(join(directory, 'file.txt'), ['x'])).rejects.toThrow();
    expect(readdirSync(directory)).toEqual(['file.txt']);
  });
});
