import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { BaseStainlexClient } from './client-base';
import type { Fetch } from './internal/builtin-types';

/** A client built from the template's stand-ins. */
class StandInClient extends BaseStainlexClient {}

/** Exposes `buildURL`'s query argument, typed as the published SDK types it. */
class QueryProbeClient extends BaseStainlexClient {
  /** Builds a URL from a query typed `Record<string, unknown>`. */
  buildWithRecord(query: Record<string, unknown>): string {
    return this.buildURL('/items', query);
  }
}

describe('BaseStainlexClient, the published request-option shape', () => {
  it("lets a call's method option replace the method it sends with, as RequestOptions#method does", async () => {
    const methods: string[] = [];
    const fetch: Fetch = (_url, init) => {
      methods.push(init?.method ?? '');
      return Promise.resolve(new Response('{}', { headers: { 'content-type': 'application/json' } }));
    };
    const client = new StandInClient({ bearerToken: 'key', baseURL: 'https://api.example.invalid', fetch });

    await client.get('/items', { method: 'post', body: {} });

    expect(methods).toEqual(['POST']);
  });

  it('builds a URL from a query typed Record<string, unknown>', () => {
    const client = new QueryProbeClient({ bearerToken: 'key', baseURL: 'https://api.example.invalid' });

    expect(client.buildWithRecord({ limit: 2 })).toBe('https://api.example.invalid/items?limit=2');
  });
});

/**
 * Reads the parameter names a method of the client base template declares, as the published
 * declarations show them: a destructured parameter reads as its binding pattern.
 *
 * @param methodName - the method.
 * @returns each parameter's name or binding pattern, in order.
 */
function readParameterNames(methodName: string): string[] {
  const path = fileURLToPath(new URL('./client-base.ts', import.meta.url));
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const names: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isMethodDeclaration(node) && node.name.getText(source) === methodName) {
      names.push(...node.parameters.map((parameter) => parameter.name.getText(source)));
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

/**
 * Reads the first statement of a method of the client base template, as written.
 *
 * @param methodName - the method.
 * @returns the statement's text, or `undefined` when the method has no body.
 */
function readFirstStatement(methodName: string): string | undefined {
  const path = fileURLToPath(new URL('./client-base.ts', import.meta.url));
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  let statement: string | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isMethodDeclaration(node) && node.name.getText(source) === methodName) {
      statement = node.body?.statements[0]?.getText(source);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return statement;
}

describe('BaseStainlexClient, the published hook parameter names', () => {
  it.each([
    ['buildRequest', ['inputOptions', '{ retryCount = 0 }']],
    ['prepareOptions', ['options']],
    ['prepareRequest', ['request', '{ url, options }']],
    ['validateHeaders', ['{ values, nulls }']],
  ])(
    'hypeman-ts-22f83f9d H4: %s names its parameters as AN 0.85.0 and hypeman do',
    (methodName, expected) => {
      expect(readParameterNames(methodName)).toEqual(expected);
    },
  );
});

describe('BaseStainlexClient, the published buildRequest body', () => {
  it('hypeman-ts-22f83f9d review low 1: buildRequest works on a copy of its input options, as H:677 and AN:932 do', () => {
    expect(readFirstStatement('buildRequest')).toBe('const options = { ...inputOptions };');
  });
});
