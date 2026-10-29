import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { loadAcmeFixture } from './acme-fixture.spec-support.js';
import { MockSpecFileService } from './mock-spec-file.service.js';

describe('MockSpecFileService', () => {
  const { directory, spec } = loadAcmeFixture();
  const { yamlSourceService } = createSourcePositionsModule();
  const service = new MockSpecFileService(yamlSourceService);

  it('writes the spec to scripts/mock-spec.json', () => {
    expect(service.build(spec).path).toBe('scripts/mock-spec.json');
  });

  it('writes the spec file as JSON with the same content, in two-space indent and LF', () => {
    const { content } = service.build(spec);
    const yamlText = readFileSync(join(directory, 'openapi.yml'));

    expect(JSON.parse(content)).toEqual(yamlSourceService.parse('openapi.yml', yamlText).data);
    expect(content.startsWith('{\n  "openapi": "3.0.3",\n')).toBe(true);
    expect(content.endsWith('}\n')).toBe(true);
    expect(content).not.toContain('\r');
  });

  it('keeps what the SDK model drops, so the mock sees the spec as written', () => {
    const { content } = service.build(spec);

    expect(content).toContain('"nullable": true');
    expect(content).toContain('"/internal/health"');
  });

  it('writes the same bytes on a second run', () => {
    expect(service.build(spec)).toEqual(service.build(spec));
  });
});
