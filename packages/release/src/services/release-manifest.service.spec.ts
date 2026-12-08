import { describe, expect, it } from 'vitest';

import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import { ReleaseJsonService } from './release-json.service.js';
import { ReleaseManifestService } from './release-manifest.service.js';
import {
  buildReferenceManifestText,
  hashText,
  readPinnedHash,
  referenceReleaseFiles,
} from './release-reference.spec-support.js';

const file = '.release-please-manifest.json';

describe('ReleaseManifestService', () => {
  const service = new ReleaseManifestService(new ReleaseJsonService());

  describe.each(referenceReleaseFiles)('the real manifest of $fixture', (files) => {
    const text = buildReferenceManifestText(files);

    it('is the pinned file, byte for byte', () => {
      expect(hashText(text)).toBe(readPinnedHash(files.fixture, '.release-please-manifest.json'));
    });

    it('round-trips byte-identical, trailing newline or not', () => {
      expect(service.write(service.read(text, file))).toBe(text);
    });
  });

  it('keeps key order and indentation of a multi-package manifest', () => {
    const text = '{\n    "z": "1.0.0",\n    ".": "0.2.0",\n    "a/b": "3.0.0-beta.1"\n}\n';

    expect(service.write(service.read(text, file))).toBe(text);
  });

  it('round-trips a one-line manifest', () => {
    expect(service.write(service.read('{".":"1.5.0"}', file))).toBe('{".":"1.5.0"}');
  });

  it('finds and sets a version, changing nothing else', () => {
    const manifest = service.read('{\n  ".": "1.5.0"\n}\n', file);

    expect(service.findVersion(manifest, '.')).toBe('1.5.0');
    expect(service.findVersion(manifest, 'sub')).toBeNull();
    expect(service.write(service.withVersion(manifest, '.', '1.6.0'))).toBe(
      '{\n  ".": "1.6.0"\n}\n',
    );
    expect(service.write(service.withVersion(manifest, 'sub', '0.1.0'))).toBe(
      '{\n  ".": "1.5.0",\n  "sub": "0.1.0"\n}\n',
    );
  });

  it('throws on a non-object root or a non-string version', () => {
    expect(() => service.read('[]', file)).toThrow(ReleaseFileInvalidException);
    expect(() => service.read('{".": 1}', file)).toThrow("the version of '.' is not a string");
  });
});
