import { describe, expect, it } from 'vitest';

import { FileHeaderService } from './file-header.service.js';

describe('FileHeaderService', () => {
  const fileHeaderService = new FileHeaderService();

  it('writes nothing when the config sets no header, or only blank lines', () => {
    expect(fileHeaderService.buildCommentBlock(null, '//')).toBe('');
    expect(fileHeaderService.buildCommentBlock(' \n\n', '//')).toBe('');
  });

  it('prefixes every line with the marker and ends with one newline', () => {
    expect(
      fileHeaderService.buildCommentBlock('Copyright Acme.\nAll rights reserved.\n', '//'),
    ).toBe('// Copyright Acme.\n// All rights reserved.\n');
    expect(fileHeaderService.buildCommentBlock('Copyright Acme.', '#')).toBe('# Copyright Acme.\n');
  });

  it('puts the generated-file line below the configured block as its own block, and alone without one', () => {
    expect(fileHeaderService.buildSourceFileHeader(null, '1.2.3')).toBe(
      '// File generated from our OpenAPI spec by stainlex 1.2.3.\n\n',
    );
    expect(fileHeaderService.buildSourceFileHeader('Acme', '1.2.3')).toBe(
      '// Acme\n\n// File generated from our OpenAPI spec by stainlex 1.2.3.\n\n',
    );
  });

  it('writes a blank line as the bare marker, with no trailing space, and keeps indentation', () => {
    expect(fileHeaderService.buildCommentBlock('One\n\n  indented  \r\nTwo', '//')).toBe(
      '// One\n//\n//   indented\n// Two\n',
    );
  });
});
