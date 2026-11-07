import { type ISecuritySchemeModel, SecuritySchemeKind } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { RuntimeFilesService } from './runtime-files.service.js';

const bearerScheme: ISecuritySchemeModel = {
  name: 'BearerAuth',
  specPointer: '/components/securitySchemes/BearerAuth',
  kind: SecuritySchemeKind.bearer,
  apiKeyName: null,
  apiKeyLocation: null,
  tokenUrl: null,
  rootScopes: [],
  authKeyword: null,
  isBase64Disabled: false,
};

const oAuthScheme: ISecuritySchemeModel = {
  ...bearerScheme,
  name: 'OAuth',
  specPointer: '/components/securitySchemes/OAuth',
  kind: SecuritySchemeKind.oauth2,
  tokenUrl: 'https://auth.acme.example/token',
};

describe('RuntimeFilesService', () => {
  const runtimeFilesService = new RuntimeFilesService();

  it('ships core/pagination.ts in every SDK, and neither the template, the client stand-in nor a spec', async () => {
    const paths = (await runtimeFilesService.readRuntimeFiles('Acme', [])).map(({ path }) => path);

    expect(paths).toContain('src/core/pagination.ts');
    expect(paths).not.toContain('src/client-base.ts');
    expect(paths).not.toContain('src/client.d.ts');
    expect(paths.filter((path) => path.endsWith('.spec.ts'))).toEqual([]);
    expect(paths).toEqual([...paths].sort());
  });

  it('an SDK with no OAuth2 scheme ships no internal/oauth.ts', async () => {
    const paths = (await runtimeFilesService.readRuntimeFiles('Acme', [bearerScheme])).map(
      ({ path }) => path,
    );

    expect(paths).toContain('src/internal/headers.ts');
    expect(paths).not.toContain('src/internal/oauth.ts');
  });

  it('an SDK whose OAuth2 scheme has a tokenUrl ships internal/oauth.ts, renamed (task 45)', async () => {
    const files = await runtimeFilesService.readRuntimeFiles('Acme', [bearerScheme, oAuthScheme]);
    const oauth = files.find(({ path }) => path === 'src/internal/oauth.ts');

    expect(oauth?.content).toContain("import type { BaseAcme } from '../client';");
  });

  it('an SDK whose OAuth2 scheme has no tokenUrl ships no internal/oauth.ts', async () => {
    const files = await runtimeFilesService.readRuntimeFiles('Acme', [
      { ...oAuthScheme, tokenUrl: null },
    ]);

    expect(files.map(({ path }) => path)).not.toContain('src/internal/oauth.ts');
  });

  it('renames all three placeholders in every copied file', async () => {
    const files = await runtimeFilesService.readRuntimeFiles('Acme', []);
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
