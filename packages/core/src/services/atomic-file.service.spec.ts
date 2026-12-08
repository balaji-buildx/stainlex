import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import type { IIoFailureMapper } from '../interfaces/i-io-failure-mapper.js';
import { AtomicFileService } from './atomic-file.service.js';

/** A mapper whose exception records what it was built from. */
class FakeIoFailure extends Error {
  constructor(
    readonly action: 'read' | 'write',
    readonly reason: string,
  ) {
    super(`${action}: ${reason}`);
  }
}

const toFailure: IIoFailureMapper = (action, reason) => new FakeIoFailure(action, reason);

describe('AtomicFileService', () => {
  const root = mkdtempSync(join(tmpdir(), 'stainlex-atomic-file-'));
  const service = new AtomicFileService();

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('replaces the file and leaves no temporary file', () => {
    const path = join(root, 'a.yml');
    writeFileSync(path, 'old\n');

    service.writeAtomically(path, 'new\n', toFailure);

    expect(service.readText(path, toFailure)).toBe('new\n');
    expect(readdirSync(root).filter((name) => name.endsWith('.tmp'))).toEqual([]);
  });

  it('keeps the original file mode', () => {
    const path = join(root, 'mode.yml');
    writeFileSync(path, 'old\n');
    chmodSync(path, 0o600);
    const before = statSync(path).mode;

    service.writeAtomically(path, 'new\n', toFailure);

    expect(statSync(path).mode).toBe(before);
  });

  it('removes the temporary file and throws the mapper exception when the rename fails', () => {
    const path = join(root, 'directory.yml');
    mkdirSync(path);

    expect(() => service.writeAtomically(path, 'new\n', toFailure)).toThrow(FakeIoFailure);
    expect(existsSync(join(root, '.directory.yml.stainlex.tmp'))).toBe(false);
  });

  it('throws the mapper exception when the file cannot be read', () => {
    const missing = join(root, 'missing.yml');

    expect(() => service.readText(missing, toFailure)).toThrow(FakeIoFailure);
    expect(readFileSync(join(root, 'a.yml'), 'utf8')).toBe('new\n');
  });
});
