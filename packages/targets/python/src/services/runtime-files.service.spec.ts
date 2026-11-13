import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { RuntimeFilesService } from './runtime-files.service.js';

describe('RuntimeFilesService', () => {
  let runtimeDirectory: string;

  beforeAll(() => {
    runtimeDirectory = mkdtempSync(join(tmpdir(), 'stainlex-python-runtime-'));
    mkdirSync(join(runtimeDirectory, 'src', '_utils'), { recursive: true });
    mkdirSync(join(runtimeDirectory, 'templates'), { recursive: true });
    writeFileSync(join(runtimeDirectory, 'src', '_qs.py'), 'QS = 1\r\n');
    writeFileSync(
      join(runtimeDirectory, 'src', '_utils', '_logs.py'),
      'logger = getLogger("_stainlex_pkg")\nenv = environ.get("STAINLEX_ENV_PREFIX_LOG")\n',
    );
    writeFileSync(
      join(runtimeDirectory, 'src', '_utils', '__init__.py'),
      'from ._logs import logger as logger\n',
    );
    writeFileSync(
      join(runtimeDirectory, 'templates', '_resource.py'),
      'class __CLIENT__Base: ...\n',
    );
    writeFileSync(
      join(runtimeDirectory, 'templates', '_streaming.py'),
      'from _stainlex_pkg import __CLIENT__Error\n',
    );
    mkdirSync(join(runtimeDirectory, 'conditional', '_decoders'), { recursive: true });
    writeFileSync(join(runtimeDirectory, 'conditional', '_decoders', 'jsonl.py'), 'J = 1\n');
  });

  afterAll(() => {
    rmSync(runtimeDirectory, { recursive: true, force: true });
  });

  it('reads the runtime core recursively, as POSIX paths in name order, LF only', async () => {
    const files = await new RuntimeFilesService(runtimeDirectory).readRuntimeFiles('acme', 'ACME');

    expect(files.map(({ path }) => path)).toEqual([
      'src/acme/_qs.py',
      'src/acme/_utils/__init__.py',
      'src/acme/_utils/_logs.py',
    ]);
    expect(files[0]?.content).toBe('QS = 1\n');
  });

  it('names the package and the environment variable prefix where the runtime core holds their placeholders', async () => {
    const files = await new RuntimeFilesService(runtimeDirectory).readRuntimeFiles(
      'acme',
      'ACME_SDK',
    );

    expect(files.find(({ path }) => path.endsWith('_logs.py'))?.content).toBe(
      'logger = getLogger("acme")\nenv = environ.get("ACME_SDK_LOG")\n',
    );
  });

  it('fills the client and package names into the templates, and keeps the banner to the bannered ones', async () => {
    const files = await new RuntimeFilesService(runtimeDirectory).readTemplateFiles('acme', 'Acme');

    expect(files).toEqual({
      bannered: [{ path: 'src/acme/_resource.py', content: 'class AcmeBase: ...\n' }],
      slotted: [{ path: 'src/acme/_streaming.py', content: 'from acme import AcmeError\n' }],
    });
  });

  it('reads the JSON Lines decoder from its own folder', async () => {
    const files = await new RuntimeFilesService(runtimeDirectory).readJsonLinesFiles('acme');

    expect(files).toEqual([{ path: 'src/acme/_decoders/jsonl.py', content: 'J = 1\n' }]);
  });
});
