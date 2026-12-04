import { fileURLToPath } from 'node:url';

import { type IPaginationSchemeModel, type ISdkModel } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import {
  createTestTypesServices,
  withPythonPackage,
  formatPythonSource,
} from './python-fixture.spec-support.js';

const paginationFixtureDirectory = fileURLToPath(
  new URL('../../../../conformance/fixtures/pagination/', import.meta.url),
);

/** Finds one scheme of the conformance `pagination` fixture by its configured name. */
function requireScheme(model: ISdkModel, name: string): IPaginationSchemeModel {
  const scheme = model.paginationSchemes.find((candidate) => candidate.name === name);
  if (scheme === undefined) {
    throw new Error(`the fixture has no scheme ${name}`);
  }
  return scheme;
}

/** The reason a build is refused with, or `null` when it is not refused. */
function findRefusalReason(build: () => unknown): string | null {
  try {
    build();
    return null;
  } catch (error) {
    return error instanceof UnwritableSdkModelException ? error.reason : null;
  }
}

describe('PaginationFileService', () => {
  const { paginationFileService } = createTestTypesServices();
  let model: ISdkModel;

  /** Builds `pagination.py` for a model holding only the named schemes, formatted as written. */
  async function writeSchemes(...names: string[]): Promise<string> {
    const file = paginationFileService.buildPaginationFile(
      withPythonPackage(
        {
          ...model,
          paginationSchemes: names.map((name) => requireScheme(model, name)),
        },
        'acme',
      ),
    );
    if (file === null) {
      throw new Error('no pagination file');
    }
    return formatPythonSource(file);
  }

  beforeAll(async () => {
    model = await buildFixtureModel(paginationFixtureDirectory, ['python']);
  });

  it('writes no file for an SDK with no scheme', () => {
    expect(
      paginationFileService.buildPaginationFile(
        withPythonPackage({ ...model, paginationSchemes: [] }, 'acme'),
      ),
    ).toBeNull();
  });

  it('writes a cursor scheme as the token page A shows: a sync and an async class named by the scheme', async () => {
    const source = await writeSchemes('cursor_page');

    expect(source).toContain('__all__ = ["SyncCursorPage", "AsyncCursorPage"]');
    expect(source).toContain(
      'class SyncCursorPage(BaseSyncPage[_T], BasePage[_T], Generic[_T]):\n    data: List[_T]\n    next_cursor: Optional[str] = None\n    has_more: Optional[bool] = None\n',
    );
    expect(source).toContain(
      'class AsyncCursorPage(BaseAsyncPage[_T], BasePage[_T], Generic[_T]):\n',
    );
    expect(source).toContain(
      '        next_cursor = self.next_cursor\n        if not next_cursor:\n            return None\n\n        return PageInfo(params={"after": next_cursor})\n',
    );
    expect(source).toContain(
      '        has_more = self.has_more\n        if has_more is not None and has_more is False:\n            return False\n\n        return super().has_next_page()\n',
    );
    expect(source).toMatchSnapshot();
  });

  it('writes a cursor_id scheme with a previous parameter as the id page L shows, backward from the first item', async () => {
    const source = await writeSchemes('cursor_id_page');

    expect(source).toContain('class CursorIDPageItem(Protocol):\n    id: Optional[str]\n');
    expect(source).toContain(
      '        is_forwards = not self._options.params.get("ending_before", False)\n',
    );
    expect(source).toContain('return PageInfo(params={"starting_after": item.id})');
    expect(source).toContain('return PageInfo(params={"ending_before": item.id})');
    expect(source).toContain('item = cast(Any, data[-1])');
    expect(source).toContain('item = cast(Any, data[0])');
    expect(source).toMatchSnapshot();
  });

  it('writes a cursor scheme sent in the body as a PageInfo with json', async () => {
    const source = await writeSchemes('search_page');

    expect(source).toContain('return PageInfo(json={"cursor": next_cursor})');
    expect(source).not.toContain('def has_next_page');
  });

  it('writes a fake_page scheme as a page with no next page, once its items are a field of the body', async () => {
    const single = requireScheme(model, 'single_page');
    const body = {
      ...single,
      responseProperties: single.responseProperties.map((property) => ({
        ...property,
        isTopLevelArray: false,
      })),
    };
    const file = paginationFileService.buildPaginationFile(
      withPythonPackage({ ...model, paginationSchemes: [body] }, 'acme'),
    );
    const source = file === null ? '' : await formatPythonSource(file);

    expect(source).toContain('def next_page_info(self) -> None:');
    expect(source).toContain('        return None\n');
    expect(source).not.toContain('PageInfo(');
  });

  it('writes the pairs of several schemes in config order, importing only what they use', async () => {
    const source = await writeSchemes('cursor_page', 'cursor_id_page');

    expect(source).toContain(
      '__all__ = ["SyncCursorPage", "AsyncCursorPage", "SyncCursorIDPage", "AsyncCursorIDPage"]',
    );
    expect(source.indexOf('class SyncCursorPage')).toBeLessThan(
      source.indexOf('class CursorIDPageItem'),
    );
    expect((await writeSchemes('search_page')).includes('cast')).toBe(false);
  });

  it('writes a page_number scheme with a current page field as the page H shows: fields in config order, the next page the current plus one up to the page count', async () => {
    const numbered = requireScheme(model, 'numbered_page');
    const [items, totalPages] = numbered.responseProperties;
    if (items === undefined || totalPages === undefined) {
      throw new Error('numbered_page has data and total_pages');
    }
    const withCurrentPage = {
      ...numbered,
      responseProperties: [
        {
          ...totalPages,
          wireName: 'page',
          path: ['page'],
          paginationPurpose: 'current_page_number_field',
        },
        items,
        totalPages,
      ],
    };
    const file = paginationFileService.buildPaginationFile(
      withPythonPackage({ ...model, paginationSchemes: [withCurrentPage] }, 'acme'),
    );
    const source = file === null ? '' : await formatPythonSource(file);

    expect(source).toContain(
      'class SyncNumberedPage(BaseSyncPage[_T], BasePage[_T], Generic[_T]):\n    page: Optional[int] = None\n    data: List[_T]\n    total_pages: Optional[int] = None\n',
    );
    expect(source).toContain(
      '    def next_page_info(self) -> Optional[PageInfo]:\n        current_page = self.page\n        if current_page is None:\n            current_page = 1\n\n        total_pages = self.total_pages\n        if total_pages is not None and current_page >= total_pages:\n            return None\n\n        return PageInfo(params={"page": current_page + 1})\n',
    );
    expect(source).not.toContain('def has_next_page');
    expect(source).toMatchSnapshot();
  });

  it.each([
    ['link_page', 'the cursor_url kind, which no observed page covers'],
    ['offset_page', 'the offset kind, which no observed page covers'],
    ['numbered_page', 'a cursor without its page_number_param or current_page_number_field'],
    ['single_page', 'response field items is the whole body'],
    ['continuing_page', 'continue_on_empty_items, which no observed page overrides'],
  ])(
    'refuses %s with Unsupported/NotYetWritten, since no observed page covers it',
    (name, reason) => {
      const refused = (): unknown =>
        paginationFileService.buildPaginationFile(
          withPythonPackage({ ...model, paginationSchemes: [requireScheme(model, name)] }, 'acme'),
        );

      expect(findRefusalReason(refused)).toBe(reason);
    },
  );

  it('anthropic-sdk-python-0.90.0: writes a request field of no purpose, such as limit, into no page, as A does (parity round 1, M7; A pagination.py:13-47@40155da)', async () => {
    const cursorPage = requireScheme(model, 'cursor_page');
    const [nextParam] = cursorPage.requestProperties;
    if (nextParam === undefined) {
      throw new Error('cursor_page has a request field');
    }
    const limit = { ...nextParam, name: 'limit', wireName: 'limit', paginationPurpose: null };
    const withLimit = {
      ...cursorPage,
      requestProperties: [limit, ...cursorPage.requestProperties],
    };
    const source = await formatPythonSource(
      paginationFileService.buildPaginationFile(
        withPythonPackage({ ...model, paginationSchemes: [withLimit] }, 'acme'),
      ) ?? { path: '', content: '' },
    );

    expect(source).toBe(await writeSchemes('cursor_page'));
  });

  it('refuses a description, which no observed page carries', () => {
    const described = { ...requireScheme(model, 'cursor_page'), description: 'Accounts.' };

    expect(() =>
      paginationFileService.buildPaginationFile(
        withPythonPackage({ ...model, paginationSchemes: [described] }, 'acme'),
      ),
    ).toThrow(UnwritableSdkModelException);
  });
});
