import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OutputWriteFailedException } from '../exceptions/output-write-failed.exception.js';
import type { IOutputFile } from '../interfaces/i-output-file.js';
import type { IRandom } from '../ports/random.port.js';
import { NodeFileSystemService } from './node-file-system.service.js';
import { OutputFileWriterService } from './output-file-writer.service.js';

const fixedRandom: IRandom = { nextFloat: () => 0.5 };

describe('OutputFileWriterService', () => {
  let workDirectory: string;
  let outputPath: string;
  let fileSystem: NodeFileSystemService;
  let writer: OutputFileWriterService;

  beforeEach(async () => {
    workDirectory = await mkdtemp(join(tmpdir(), 'stainlex-writer-kit-'));
    outputPath = join(workDirectory, 'sdk');
    fileSystem = new NodeFileSystemService();
    writer = new OutputFileWriterService(fileSystem, fixedRandom);
  });

  afterEach(async () => {
    await rm(workDirectory, { recursive: true, force: true });
  });

  /** Everything beside the output path, which must be nothing but the output path itself. */
  async function listSiblings(): Promise<string[]> {
    return readdir(workDirectory);
  }

  function file(path: string, content = 'x\n'): IOutputFile {
    return { path, content };
  }

  it('normalises CRLF to LF and ensures one trailing newline', async () => {
    await writer.writeAtomically(outputPath, [
      file('crlf.ts', 'a\r\nb\r\n'),
      file('bare.ts', 'a\nb'),
      file('many.ts', 'a\n\n\n'),
    ]);

    expect(await readFile(join(outputPath, 'crlf.ts'), 'utf8')).toBe('a\nb\n');
    expect(await readFile(join(outputPath, 'bare.ts'), 'utf8')).toBe('a\nb\n');
    expect(await readFile(join(outputPath, 'many.ts'), 'utf8')).toBe('a\n');
  });

  it('writes nested files, creating their directories', async () => {
    await writer.writeAtomically(outputPath, [file('src/resources/users.ts', 'u\n')]);

    expect(await readFile(join(outputPath, 'src', 'resources', 'users.ts'), 'utf8')).toBe('u\n');
  });

  it('writes files in path order regardless of input order', async () => {
    const written: string[] = [];
    const original = fileSystem.writeFile.bind(fileSystem);
    vi.spyOn(fileSystem, 'writeFile').mockImplementation(async (path, content) => {
      written.push(path);
      await original(path, content);
    });

    await writer.writeAtomically(outputPath, [
      file('b.ts'),
      file('src/a.ts'),
      file('B.ts'),
      file('a.ts'),
    ]);

    const relativePaths = written.map((path) =>
      path.split(/\.stainlex-tmp-\w+[\\/]/)[1]?.replaceAll('\\', '/'),
    );
    expect(relativePaths).toEqual(['B.ts', 'a.ts', 'b.ts', 'src/a.ts']);
  });

  it('replaces the previous output and leaves no temporary directory behind', async () => {
    await mkdir(outputPath);
    await writeFile(join(outputPath, 'sentinel.txt'), 'old');

    await writer.writeAtomically(outputPath, [file('new.ts')]);

    expect(await readdir(outputPath)).toEqual(['new.ts']);
    expect(await listSiblings()).toEqual(['sdk']);
  });

  it('a failing write leaves the previous output_path untouched', async () => {
    await mkdir(outputPath);
    await writeFile(join(outputPath, 'sentinel.txt'), 'old');
    const original = fileSystem.writeFile.bind(fileSystem);
    let writes = 0;
    vi.spyOn(fileSystem, 'writeFile').mockImplementation(async (path, content) => {
      writes += 1;
      if (writes === 3) {
        throw new Error('disk full');
      }
      await original(path, content);
    });

    const failure = writer.writeAtomically(outputPath, [file('a.ts'), file('b.ts'), file('c.ts')]);

    await expect(failure).rejects.toBeInstanceOf(OutputWriteFailedException);
    await expect(failure).rejects.toThrow('disk full');
    expect(await readdir(outputPath)).toEqual(['sentinel.txt']);
    expect(await readFile(join(outputPath, 'sentinel.txt'), 'utf8')).toBe('old');
    expect(await listSiblings()).toEqual(['sdk']);
  });

  it('puts the previous output back when the swap itself fails', async () => {
    await mkdir(outputPath);
    await writeFile(join(outputPath, 'sentinel.txt'), 'old');
    const original = fileSystem.rename.bind(fileSystem);
    vi.spyOn(fileSystem, 'rename').mockImplementation(async (from, to) => {
      if (from.includes('.stainlex-tmp-')) {
        throw new Error('rename refused');
      }
      await original(from, to);
    });

    await expect(writer.writeAtomically(outputPath, [file('a.ts')])).rejects.toBeInstanceOf(
      OutputWriteFailedException,
    );

    expect(await readdir(outputPath)).toEqual(['sentinel.txt']);
    expect(await listSiblings()).toEqual(['sdk']);
  });

  it('exposes a stable code and exit 1 on failure', async () => {
    const failure = await writer
      .writeAtomically(outputPath, [file('/etc/passwd')])
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(OutputWriteFailedException);
    expect(failure).toMatchObject({ code: 'outputWriteFailed', exitCode: 1 });
  });

  it.each([
    ['an absolute POSIX path', '/etc/passwd'],
    ['a Windows drive path', 'C:/Windows/x.ts'],
    ['a Windows backslash path', 'src\\x.ts'],
    ['a parent traversal', '../escape.ts'],
    ['a nested parent traversal', 'src/../../escape.ts'],
    ['an empty path', ''],
    ['the output root itself', '.'],
  ])('rejects %s and writes nothing', async (_label, path) => {
    await mkdir(outputPath);
    await writeFile(join(outputPath, 'sentinel.txt'), 'old');

    await expect(
      writer.writeAtomically(outputPath, [file('ok.ts'), file(path)]),
    ).rejects.toBeInstanceOf(OutputWriteFailedException);

    expect(await readdir(outputPath)).toEqual(['sentinel.txt']);
    expect(await listSiblings()).toEqual(['sdk']);
  });

  it('rejects two files that resolve to the same path', async () => {
    await expect(
      writer.writeAtomically(outputPath, [file('a/b.ts'), file('a/./b.ts')]),
    ).rejects.toBeInstanceOf(OutputWriteFailedException);

    expect(await listSiblings()).toEqual([]);
  });
});
