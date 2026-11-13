import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import type { IJsonExtraFile } from '../interfaces/i-release-extra-file.js';
import { ExtraFilesUpdaterService } from './extra-files-updater.service.js';
import { ReleaseJsonService } from './release-json.service.js';

const cached = (path: string): string =>
  fileURLToPath(new URL(`../../../../test/reference/.cache/${path}`, import.meta.url));
const knockGoVersion = cached('knock-go-1.5.0-source/internal/version.go');
const knockGoReadme = cached('knock-go-1.5.0-source/README.md');
const hasKnockGo = existsSync(knockGoVersion) && existsSync(knockGoReadme);

const packageEntry: IJsonExtraFile = {
  type: 'json',
  path: 'packages/mcp-server/package.json',
  jsonpath: '$.version',
};

describe('ExtraFilesUpdaterService', () => {
  const service = new ExtraFilesUpdaterService(new ReleaseJsonService());

  it('rewrites the line marked x-release-please-version', () => {
    const content = 'a = 1\n__version__ = "0.90.0"  # x-release-please-version\nb = "0.90.0"\n';

    expect(service.update('src/_version.py', content, '0.91.0')).toBe(
      'a = 1\n__version__ = "0.91.0"  # x-release-please-version\nb = "0.90.0"\n',
    );
  });

  it('rewrites versions inside a start/end block only, keeping the v', () => {
    const lines = (inside: string): string =>
      [
        'v1.5.0 outside',
        '<!-- x-release-please-start-version -->',
        inside,
        '<!-- x-release-please-end -->',
        'v1.5.0 outside again',
        '',
      ].join('\n');

    expect(service.update('README.md', lines("go get -u 'x@v1.5.0'"), '1.6.0-alpha.2')).toBe(
      lines("go get -u 'x@v1.6.0-alpha.2'"),
    );
  });

  it('is byte-identical when the version does not change', () => {
    const content = 'v = "1.0.0" // x-release-please-version\r\nmore\r\n';

    expect(service.update('v.go', content, '1.0.0')).toBe(content);
  });

  it('throws for a file with no marker', () => {
    expect(() => service.update('README.md', 'version 1.0.0\n', '1.1.0')).toThrow(
      ReleaseFileInvalidException,
    );
  });

  it('sets only the root version of a json entry, every other byte kept', () => {
    const content =
      '{\n    "name": "x",\n    "deps": { "version": "9.9.9" },\n    "version": "0.17.0",\n    "files": ["a"]\n}\n';

    expect(service.update(packageEntry, content, '0.18.0')).toBe(
      content.replace('"0.17.0"', '"0.18.0"'),
    );
  });

  it('throws for a json entry with no string root version', () => {
    expect(() => service.update(packageEntry, '{"name":"x"}', '1.0.0')).toThrow(
      "its root has no string 'version' property",
    );
    expect(() => service.update(packageEntry, '{"a":{"version":"1.0.0"}}', '1.1.0')).toThrow(
      ReleaseFileInvalidException,
    );
  });

  it.skipIf(!hasKnockGo)('bumps the real knock-go version.go and README.md', () => {
    const goFile = readFileSync(knockGoVersion, 'utf8');
    const readme = readFileSync(knockGoReadme, 'utf8');

    expect(service.update('internal/version.go', goFile, '1.6.0')).toBe(
      goFile.replace('"1.5.0"', '"1.6.0"'),
    );
    expect(service.update('README.md', readme, '1.6.0')).toBe(
      readme.replace('knock-go@v1.5.0', 'knock-go@v1.6.0'),
    );
  });
});
