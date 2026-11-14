import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { requirePythonWheelhouse } from '../../../../../tools/seed-python-wheelhouse.mjs';
import { ruffenDocsLines } from '../constants/ruffen-docs-script.constant.js';
import {
  installPython,
  installTimeoutMs,
  repositoryRoot,
  spawnCapture,
} from '../../test/python-process.js';

/**
 * Loads the written docs formatter as a module, replaces its ruff call with a recorder that
 * re-indents two-space bodies and rejects a snippet that says BAD, runs `main` on a Markdown file and
 * prints what happened as JSON.
 */
const driver = [
  'import importlib.util, json, sys',
  'spec = importlib.util.spec_from_file_location("ruffen", sys.argv[1])',
  'ruffen = importlib.util.module_from_spec(spec)',
  'spec.loader.exec_module(ruffen)',
  'calls = []',
  'def fake_check_output(arguments, encoding, input):',
  '    calls.append(arguments[-1])',
  '    if "BAD" in input:',
  '        raise ValueError("boom")',
  String.raw`    return input.replace("\n  ", "\n    ")`,
  'ruffen.subprocess.check_output = fake_check_output',
  'code = ruffen.main(sys.argv[3:] + [sys.argv[2]])',
  'print(json.dumps({"code": code, "calls": calls, "text": open(sys.argv[2], encoding="UTF-8").read()}))',
].join('\n');

const markdown = [
  '# Docs',
  '',
  '```python',
  'def f(a):',
  '  return a',
  '```',
  '',
  '```pycon',
  '>>> y = 1',
  '>>> def g(a):',
  '...   return a',
  '3',
  '```',
  '',
].join('\n');

interface IDocsRun {
  code: number;
  calls: string[];
  text: string;
}

describe('the written scripts/utils/ruffen-docs.py, run on Python (M5a task 420)', () => {
  let root: string;
  let python: string;
  let scriptPath: string;

  beforeAll(async () => {
    requirePythonWheelhouse(repositoryRoot);
    root = mkdtempSync(join(tmpdir(), 'stainlex-ruffen-docs-'));
    python = await installPython(root, 2);
    scriptPath = join(root, 'ruffen-docs.py');
    writeFileSync(scriptPath, `${ruffenDocsLines.join('\n')}\n`);
    writeFileSync(join(root, 'driver.py'), driver);
  }, installTimeoutMs);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /** Runs the formatter over a Markdown text with the given arguments. */
  async function run(text: string, flags: string[]): Promise<IDocsRun> {
    const docsPath = join(root, 'docs.md');
    writeFileSync(docsPath, text);
    const result = await spawnCapture(python, [
      '-I',
      join(root, 'driver.py'),
      scriptPath,
      docsPath,
      ...flags,
    ]);
    if (result.status !== 0) {
      throw new Error(result.stderr);
    }
    return {
      ...(JSON.parse(
        result.stdout
          .split('\n')
          .filter((line) => line.startsWith('{'))
          .join(''),
      ) as IDocsRun),
      // Python writes the platform's newline in text mode, so a Windows run reads CRLF back
      text: readFileSync(docsPath, 'utf8').replace(/\r\n/g, '\n'),
    };
  }

  it('formats python blocks, and each pycon statement with its continuation, at the given line length', async () => {
    const { code, calls, text } = await run(markdown, ['-l', '80']);

    expect(code).toBe(0);
    expect(calls).toEqual(['--line-length=80', '--line-length=80', '--line-length=80']);
    expect(text).toBe(
      [
        '# Docs',
        '',
        '```python',
        'def f(a):',
        '    return a',
        '```',
        '',
        '```pycon',
        '>>> y = 1',
        '>>> def g(a):',
        '...     return a',
        '...',
        '3',
        '```',
        '',
      ].join('\n'),
    );
  });

  it('formats at line length 100 by default', async () => {
    expect((await run(markdown, [])).calls).toEqual([
      '--line-length=100',
      '--line-length=100',
      '--line-length=100',
    ]);
  });

  it('reports a block ruff rejects with its line, leaves it, and exits 1 unless -E is given', async () => {
    const bad = ['# Docs', '', '```python', 'BAD', '```', ''].join('\n');

    expect(await run(bad, [])).toMatchObject({ code: 1, text: bad });
    expect(await run(bad, ['-E'])).toMatchObject({ code: 0, text: bad });
  });
});
