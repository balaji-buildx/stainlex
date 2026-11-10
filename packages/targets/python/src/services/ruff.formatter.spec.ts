import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

import { FormatterFailedException } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { RuffFormatter } from './ruff.formatter.js';

/** The pinned WASM build. A bump is deliberate and re-pins `windowsResultSha256` below. */
const pinnedRuffVersion = '0.17.3';

/**
 * SHA-256 of the formatted `messyCrlf` on Windows with ruff-wasm-nodejs 0.17.3 (folded in from the
 * task 312 spike; the adapter's cited settings give the spike's bytes unchanged). Task 328's Linux run must give the same
 * bytes; a difference there is a cross-OS difference, never a reason to re-pin.
 */
const windowsResultSha256 = '26394670f8ddc2e8bb29143e179e74d71abe756ef26c0455f71bc4c3588b6ac2';

/** Unsorted imports, odd spacing, a docstring example and a line over 120 characters, with CRLF. */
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

const requirePackage = createRequire(import.meta.url);

/** The installed WASM package's manifest, for its version. */
interface IRuffPackageManifest {
  version: string;
}

describe('RuffFormatter', () => {
  const formatter = new RuffFormatter();

  it('sorts imports, formats to the Stainless settings, and writes LF only', async () => {
    const { path, content } = await formatter.format({ path: 'src/acme/a.py', content: messyCrlf });

    expect(path).toBe('src/acme/a.py');
    expect(content).not.toContain('\r');
    expect(
      content.startsWith('import os\nimport sys\nimport json\nfrom typing import Dict\n'),
    ).toBe(true);
    expect(content).toContain('def f(a, b):');
    expect(content).toContain('>>> f(1, 2)');
    expect(content).toContain('    return {\n        "k": a,');
  });

  it('is idempotent: formatting its own output gives the same bytes', async () => {
    const once = await formatter.format({ path: 'a.py', content: messyCrlf });
    const twice = await formatter.format(once);

    expect(twice.content).toBe(once.content);
  });

  it('gives the same bytes for CRLF and LF input', async () => {
    const fromCrlf = await formatter.format({ path: 'a.py', content: messyCrlf });
    const fromLf = await formatter.format({
      path: 'a.py',
      content: messyCrlf.replaceAll('\r\n', '\n'),
    });

    expect(fromCrlf.content).toBe(fromLf.content);
  });

  it('leaves a file with no import block to sort to the formatter alone', async () => {
    const { content } = await formatter.format({ path: 'a.py', content: 'x  =  1\r\n' });

    expect(content).toBe('x = 1\n');
  });

  it('throws a FormatterFailedException naming the file for a syntax error', async () => {
    const failure = formatter.format({ path: 'src/acme/broken.py', content: 'def f(:\n  pass\n' });

    await expect(failure).rejects.toBeInstanceOf(FormatterFailedException);
    await expect(failure).rejects.toMatchObject({ path: 'src/acme/broken.py' });
    await expect(failure).rejects.toThrow(/^Could not format src\/acme\/broken\.py: /);
  });

  it('gives the pinned bytes with the pinned WASM build (the cross-OS check, task 328)', async () => {
    const manifest = requirePackage(
      '@astral-sh/ruff-wasm-nodejs/package.json',
    ) as IRuffPackageManifest;
    const { content } = await formatter.format({ path: 'a.py', content: messyCrlf });

    expect(manifest.version).toBe(pinnedRuffVersion);
    expect(createHash('sha256').update(content).digest('hex')).toBe(windowsResultSha256);
  });
});
