import { describe, expect, it } from 'vitest';

import { RuntimeFilesService } from './runtime-files.service.js';

describe('RuntimeFilesService', () => {
  const runtimeFilesService = new RuntimeFilesService();

  it('ships core/pagination.ts in every SDK, and neither the template, the client stand-in nor a spec', async () => {
    const paths = (await runtimeFilesService.readRuntimeFiles('Acme')).map(({ path }) => path);

    expect(paths).toContain('src/core/pagination.ts');
    expect(paths).not.toContain('src/client-base.ts');
    expect(paths).not.toContain('src/client.d.ts');
    expect(paths.filter((path) => path.endsWith('.spec.ts'))).toEqual([]);
    expect(paths).toEqual([...paths].sort());
  });

  it('ships no WebSocket runtime file: core/websocket.ts and internal/ws/ stay behind', async () => {
    const paths = (await runtimeFilesService.readRuntimeFiles('Acme')).map(({ path }) => path);

    expect(
      paths.filter(
        (path) => path === 'src/core/websocket.ts' || path.startsWith('src/internal/ws/'),
      ),
    ).toEqual([]);
  });

  it('renames all three placeholders in every copied file', async () => {
    const files = await runtimeFilesService.readRuntimeFiles('Acme');
    const contentOf = (path: string): string =>
      files.find((file) => file.path === path)?.content ?? '';

    expect(contentOf('src/core/resource.ts')).toContain('protected _client: BaseAcme;');
    expect(contentOf('src/core/error.ts')).toContain('export class AcmeError extends Error');
    for (const file of files) {
      expect(file.content, file.path).not.toMatch(/StainlexClient|StainlexError/);
    }
  });

  it('reads the client base template as written, with its placeholders and slot markers', async () => {
    const template = await runtimeFilesService.readClientBaseTemplate();

    expect(template).toContain('export class BaseStainlexClient {');
    expect(template).toContain('// @stainlex-slot statics');
  });
});
