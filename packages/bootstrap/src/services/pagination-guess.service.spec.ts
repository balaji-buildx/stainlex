import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import {
  SpecPointerService,
  type IOpenApiDocument,
  type IOpenApiOperation,
  type IOpenApiParameter,
  type IOpenApiSchema,
} from '@stainlex/openapi';
import { PaginationKind } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { initPaginationMatchers } from '../constants/init-pagination-matchers.constant.js';
import { createBootstrapModule } from '../bootstrap.module.js';
import type { IPaginationGuess } from '../interfaces/i-pagination-guess.js';

const { resourceGuessService, methodGuessService, paginationGuessService } = createBootstrapModule(
  new SpecPointerService(),
);

/** A query parameter of the given JSON type. */
function query(name: string, type: string): IOpenApiParameter {
  return { name, in: 'query', schema: { type } };
}

/** A list operation with the query parameters and a 200 JSON object body of the given properties. */
function listOperation(
  parameters: IOpenApiParameter[],
  properties: Record<string, IOpenApiSchema>,
): IOpenApiOperation {
  return {
    parameters,
    responses: {
      '200': { content: { 'application/json': { schema: { type: 'object', properties } } } },
    },
  };
}

/** An array of objects with a string `id`. */
const items: IOpenApiSchema = {
  type: 'array',
  items: { type: 'object', properties: { id: { type: 'string' } } },
};

/** Builds a document with one `GET` operation per path. */
function documentOf(paths: Record<string, IOpenApiOperation>): IOpenApiDocument {
  return {
    openapi: '3.1.0',
    info: { title: 'Test' },
    paths: Object.fromEntries(Object.entries(paths).map(([path, get]) => [path, { get }])),
  };
}

/** Guesses resources, names methods, then matches pagination. */
function guessPaginationOf(document: IOpenApiDocument): IPaginationGuess {
  const methods = methodGuessService.nameMethods(
    resourceGuessService.guess(document),
    new DiagnosticCollector(diagnosticCatalogue),
  );
  return paginationGuessService.guessPagination(document, methods);
}

/** A cursor-paginated list over `data` and `next_cursor`. */
const cursorList = (): IOpenApiOperation =>
  listOperation([query('cursor', 'string')], {
    data: { type: 'array', items: { type: 'object' } },
    next_cursor: { type: 'string' },
  });

describe('PaginationGuessService', () => {
  it('matches data and next_cursor to a cursor scheme with items and next_cursor_field', () => {
    const guess = guessPaginationOf(documentOf({ '/accounts': cursorList() }));

    expect(guess.unmatchedMethodPaths).toEqual([]);
    expect(guess.schemes).toEqual([
      {
        name: 'cursor_page',
        type: PaginationKind.cursor,
        request: [
          {
            name: 'cursor',
            schemaType: 'string',
            purpose: 'next_cursor_param',
            isItemField: false,
          },
        ],
        response: [
          { name: 'data', schemaType: 'array', purpose: 'items', isItemField: false },
          {
            name: 'next_cursor',
            schemaType: 'string',
            purpose: 'next_cursor_field',
            isItemField: false,
          },
        ],
        methodPaths: ['accounts.list'],
      },
    ]);
  });

  it('shares one scheme between two lists of one shape', () => {
    const guess = guessPaginationOf(
      documentOf({ '/accounts': cursorList(), '/cards': cursorList() }),
    );

    expect(guess.schemes.map(({ name, methodPaths }) => [name, methodPaths])).toEqual([
      ['cursor_page', ['accounts.list', 'cards.list']],
    ]);
  });

  it('names another shape of one type with a numbered suffix', () => {
    const other = listOperation([query('page_token', 'string')], {
      items: { type: 'array', items: { type: 'object' } },
      next_page_token: { type: 'string' },
    });
    const guess = guessPaginationOf(documentOf({ '/accounts': cursorList(), '/cards': other }));

    expect(guess.schemes.map(({ name }) => name)).toEqual(['cursor_page', 'cursor_page_2']);
  });

  it('matches starting_after with an item id to a cursor_id scheme', () => {
    const operation = listOperation(
      [query('starting_after', 'string'), query('ending_before', 'string')],
      { data: items, has_more: { type: 'boolean' } },
    );
    const [scheme] = guessPaginationOf(documentOf({ '/cards': operation })).schemes;

    expect(scheme?.type).toBe(PaginationKind.cursorId);
    expect(scheme?.request.map(({ purpose }) => purpose)).toEqual([
      'next_cursor_id_param',
      'previous_cursor_id_param',
    ]);
    expect(
      scheme?.response.map(({ name, purpose, isItemField }) => [name, purpose, isItemField]),
    ).toEqual([
      ['data', 'items', false],
      ['has_more', 'has_next_page', false],
      ['id', 'cursor_item_id', true],
    ]);
  });

  it('matches offset, page_number and cursor_url lists', () => {
    const guess = guessPaginationOf(
      documentOf({
        '/a': listOperation([query('offset', 'integer')], {
          results: items,
          total: { type: 'integer' },
        }),
        '/b': listOperation([query('page', 'integer')], {
          items,
          total_pages: { type: 'integer' },
        }),
        '/c': listOperation([], { data: items, next: { type: 'string' } }),
      }),
    );

    expect(guess.schemes.map(({ type }) => type)).toEqual([
      PaginationKind.offset,
      PaginationKind.pageNumber,
      PaginationKind.cursorUrl,
    ]);
  });

  it('leaves a list that matches nothing without a scheme', () => {
    const guess = guessPaginationOf(
      documentOf({
        '/accounts': listOperation([query('limit', 'integer')], { data: items }),
        '/cards': cursorList(),
      }),
    );

    expect(guess.unmatchedMethodPaths).toEqual(['accounts.list']);
    expect(guess.schemes.flatMap(({ methodPaths }) => methodPaths)).toEqual(['cards.list']);
  });

  it('reads parameters and the body through component references', () => {
    const document: IOpenApiDocument = {
      ...documentOf({
        '/accounts': {
          parameters: [{ $ref: '#/components/parameters/Cursor' }],
          responses: { '200': { $ref: '#/components/responses/Page' } },
        },
      }),
      components: {
        parameters: { Cursor: query('cursor', 'string') },
        schemas: {
          Page: { type: 'object', properties: { data: items, next_cursor: { type: 'string' } } },
        },
        responses: {
          Page: {
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Page' } } },
          },
        },
      },
    };

    expect(guessPaginationOf(document).schemes.map(({ type }) => type)).toEqual([
      PaginationKind.cursor,
    ]);
  });

  it('never proposes fake_page for any fixture spec', () => {
    const fixtures: IOpenApiDocument[] = [
      documentOf({ '/accounts': cursorList() }),
      documentOf({ '/accounts': listOperation([], { data: items }) }),
      documentOf({ '/accounts': listOperation([], {}), '/cards': { responses: {} } }),
      documentOf({ '/accounts': listOperation([query('limit', 'integer')], { data: items }) }),
    ];

    const types = fixtures.flatMap((document) =>
      guessPaginationOf(document).schemes.map(({ type }) => type),
    );

    expect(types).not.toContain(PaginationKind.fakePage);
    // An items-only list could look like a single page, yet it gets no scheme at all.
    const [, itemsOnly = documentOf({})] = fixtures;
    expect(guessPaginationOf(itemsOnly)).toEqual({
      schemes: [],
      unmatchedMethodPaths: ['accounts.list'],
    });
    expect(initPaginationMatchers.map(({ kind }) => kind)).not.toContain(PaginationKind.fakePage);
  });

  it('gives the same result when paths and properties are written in the opposite order', () => {
    const forward = documentOf({ '/a': cursorList(), '/b': cursorList() });
    const reversed = documentOf({
      '/b': listOperation([query('cursor', 'string')], {
        next_cursor: { type: 'string' },
        data: { type: 'array', items: { type: 'object' } },
      }),
      '/a': listOperation([query('cursor', 'string')], {
        next_cursor: { type: 'string' },
        data: { type: 'array', items: { type: 'object' } },
      }),
    });

    expect(guessPaginationOf(reversed)).toEqual(guessPaginationOf(forward));
  });

  it('matches a top-level list method', () => {
    const guess = guessPaginationOf(documentOf({ '/': cursorList() }));

    expect(guess.schemes.map(({ type, methodPaths }) => [type, methodPaths])).toEqual([
      [PaginationKind.cursor, ['list']],
    ]);
  });

  it('leaves a response that is itself an array unmatched', () => {
    const operation: IOpenApiOperation = {
      parameters: [query('cursor', 'string')],
      responses: { '200': { content: { 'application/json': { schema: items } } } },
    };

    expect(guessPaginationOf(documentOf({ '/accounts': operation })).unmatchedMethodPaths).toEqual([
      'accounts.list',
    ]);
  });
});
