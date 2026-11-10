import { describe, expect, it } from 'vitest';

import { YamlEditService } from './yaml-edit.service.js';

const source = [
  '# The acme SDK.',
  'organization: { name: acme }',
  'diagnostics:',
  '  ignored:',
  '    Model/Recommended: true # kept',
  '    OpenAPISpecFatalError: true',
  'targets:',
  '  typescript: { package_name: acme }',
  '',
].join('\n');

describe('YamlEditService', () => {
  const service = new YamlEditService();

  it('removes a nested key and keeps every comment, key and its order', () => {
    expect(service.removeIn(source, ['diagnostics', 'ignored', 'OpenAPISpecFatalError'])).toBe(
      source.replace('    OpenAPISpecFatalError: true\n', ''),
    );
  });

  it('leaves an empty flow mapping when the last key of a mapping is removed', () => {
    const removed = service.removeIn(source, ['diagnostics', 'ignored', 'Model/Recommended']);

    expect(service.removeIn(removed, ['diagnostics', 'ignored', 'OpenAPISpecFatalError'])).toBe(
      source.replace(/ {2}ignored:\n(?: {4}.*\n)+/, '  ignored: {}\n'),
    );
  });

  it('adds an absent top-level key after the last one', () => {
    expect(service.setIn(source, ['readme'], {})).toBe(`${source}readme: {}\n`);
  });

  it('is idempotent: removing an absent key or setting a held value changes nothing', () => {
    const withReadme = service.setIn(source, ['readme'], {});

    expect(service.removeIn(source, ['diagnostics', 'ignored', 'Absent'])).toBe(source);
    expect(service.setIn(withReadme, ['readme'], {})).toBe(withReadme);
  });
});
