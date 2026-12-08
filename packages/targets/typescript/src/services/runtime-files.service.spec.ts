import { type ISecuritySchemeModel, SecuritySchemeKind } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';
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
    const paths = (await runtimeFilesService.readRuntimeFiles('Acme', false, [])).map(
      ({ path }) => path,
    );

    expect(paths).toContain('src/core/pagination.ts');
    expect(paths).not.toContain('src/client-base.ts');
    expect(paths).not.toContain('src/client.d.ts');
    expect(paths.filter((path) => path.endsWith('.spec.ts'))).toEqual([]);
    expect(paths).toEqual([...paths].sort());
  });

  it('ships internal/builtin-types.ts, where the reference SDK keeps Fetch, RequestInfo, RequestInit and Response', async () => {
    const files = await runtimeFilesService.readRuntimeFiles('Acme', false, []);
    const builtinTypes = files.find(({ path }) => path === 'src/internal/builtin-types.ts');

    expect(builtinTypes?.content).toContain('export type Fetch =');
    expect(builtinTypes?.content).toContain('_RequestInfo as RequestInfo');
    expect(builtinTypes?.content).toContain('_RequestInit as RequestInit');
    expect(builtinTypes?.content).toContain('_Response as Response');
  });

  it('hypeman-ts-22f83f9d H1-qs: ships neither internal/qs nor the qs encoder unless they are added, and adding them swaps internal/utils/query.ts', async () => {
    const runtimeFiles = await runtimeFilesService.readRuntimeFiles('Acme', false, []);
    const withQueryStringLibrary = await runtimeFilesService.addQueryStringLibrary(runtimeFiles);
    const queryOf = (files: readonly IOutputFile[]): string | undefined =>
      files.find(({ path }) => path === 'src/internal/utils/query.ts')?.content;

    expect(runtimeFiles.map(({ path }) => path).filter((path) => path.includes('qs'))).toEqual([]);
    expect(queryOf(runtimeFiles)).not.toContain('../qs/stringify');
    const addedPaths = withQueryStringLibrary.map(({ path }) => path);
    expect(addedPaths.filter((path) => path.includes('qs'))).toEqual([
      'src/internal/qs/LICENSE.md',
      'src/internal/qs/README.md',
      'src/internal/qs/formats.ts',
      'src/internal/qs/index.ts',
      'src/internal/qs/stringify.ts',
      'src/internal/qs/types.ts',
      'src/internal/qs/utils.ts',
    ]);
    expect(addedPaths).toEqual([...addedPaths].sort());
    expect(queryOf(withQueryStringLibrary)).toContain("import * as qs from '../qs/stringify';");
    expect(withQueryStringLibrary).toHaveLength(runtimeFiles.length + 7);
  });

  it('ships no WebSocket runtime file to an SDK without a websocket method', async () => {
    const paths = (await runtimeFilesService.readRuntimeFiles('Acme', false, [])).map(
      ({ path }) => path,
    );

    expect(
      paths.filter(
        (path) => path === 'src/core/websocket.ts' || path.startsWith('src/internal/ws/'),
      ),
    ).toEqual([]);
  });

  it('ships core/websocket.ts and every internal/ws/ file, and no spec, to an SDK with a websocket method', async () => {
    const files = await runtimeFilesService.readRuntimeFiles('Acme', true, []);
    const webSocketPaths = files
      .map(({ path }) => path)
      .filter((path) => path === 'src/core/websocket.ts' || path.startsWith('src/internal/ws/'));

    expect(webSocketPaths).toEqual([
      'src/core/websocket.ts',
      'src/internal/ws/browser-socket.ts',
      'src/internal/ws/close-codes.ts',
      'src/internal/ws/node-socket.ts',
      'src/internal/ws/send-queue.ts',
      'src/internal/ws/socket.ts',
    ]);
    expect(files.find(({ path }) => path === 'src/core/websocket.ts')?.content).toContain(
      'import type { Acme } from',
    );
  });

  it('an SDK with no OAuth2 scheme ships no internal/oauth.ts', async () => {
    const paths = (await runtimeFilesService.readRuntimeFiles('Acme', false, [bearerScheme])).map(
      ({ path }) => path,
    );

    expect(paths).toContain('src/internal/headers.ts');
    expect(paths).not.toContain('src/internal/oauth.ts');
  });

  it('an SDK whose OAuth2 scheme has a tokenUrl ships internal/oauth.ts, renamed (task 45)', async () => {
    const files = await runtimeFilesService.readRuntimeFiles('Acme', false, [
      bearerScheme,
      oAuthScheme,
    ]);
    const oauth = files.find(({ path }) => path === 'src/internal/oauth.ts');

    expect(oauth?.content).toContain("import type { Acme } from '../client';");
  });

  it('an SDK whose OAuth2 scheme has no tokenUrl ships no internal/oauth.ts', async () => {
    const files = await runtimeFilesService.readRuntimeFiles('Acme', false, [
      { ...oAuthScheme, tokenUrl: null },
    ]);

    expect(files.map(({ path }) => path)).not.toContain('src/internal/oauth.ts');
  });

  it('renames all three placeholders in every copied file', async () => {
    const files = await runtimeFilesService.readRuntimeFiles('Acme', false, []);
    const contentOf = (path: string): string =>
      files.find((file) => file.path === path)?.content ?? '';

    // Without enable_treeshaking the runtime types its client as the client class (H-M7 13).
    expect(contentOf('src/core/resource.ts')).toContain('protected _client: Acme;');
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
