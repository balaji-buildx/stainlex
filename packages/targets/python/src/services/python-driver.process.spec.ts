import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { requirePythonWheelhouse } from '../../../../../tools/seed-python-wheelhouse.mjs';
import { installPython, installTimeoutMs, repositoryRoot } from '../../test/python-process.js';
import type { IClassifiedError } from '../interfaces/i-classified-error.js';

const driverScript = fileURLToPath(new URL('../../conformance/driver.py', import.meta.url));

/**
 * Loads the driver script as a module and classifies four errors built to the SDK's own class
 * hierarchy (`_exceptions.py`: `APIError`, its status and connection subclasses, the timeout
 * subclass of the connection one).
 */
const classifyScript = [
  'import importlib.util, json, sys',
  `spec = importlib.util.spec_from_file_location("driver", ${JSON.stringify(driverScript)})`,
  'driver = importlib.util.module_from_spec(spec)',
  'spec.loader.exec_module(driver)',
  'class APIError(Exception): pass',
  'class APIStatusError(APIError):',
  '    status_code = 503',
  'class AuthenticationError(APIStatusError):',
  '    status_code = 401',
  'class APIConnectionError(APIError): pass',
  'class APITimeoutError(APIConnectionError): pass',
  'errors = [APIError("overloaded"), APIStatusError("down"), AuthenticationError("no"), APIConnectionError("c"), APITimeoutError("t")]',
  'print(json.dumps([{k: c[k] for k in ("kind", "errorClass", "status")} for c in map(driver.classify, errors)]))',
].join('\n');

describe('the Python conformance driver script, classifying errors (ON-62)', () => {
  let root: string;
  let python: string;

  beforeAll(() => {
    requirePythonWheelhouse(repositoryRoot);
    root = mkdtempSync(join(tmpdir(), 'stainlex-python-driver-'));
    python = installPython(root, 2);
  }, installTimeoutMs);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('maps an APIError that has no status to errorClass api, and keeps the connection errors unclassed', () => {
    const expected: IClassifiedError[] = [
      { kind: 'client', errorClass: 'api', status: null },
      { kind: 'status', errorClass: 'api', status: 503 },
      { kind: 'status', errorClass: 'authentication', status: 401 },
      { kind: 'connection', errorClass: null, status: null },
      { kind: 'timeout', errorClass: null, status: null },
    ];
    expect(
      JSON.parse(execFileSync(python, ['-I', '-c', classifyScript], { encoding: 'utf8' })),
    ).toEqual(expected);
  });
});
