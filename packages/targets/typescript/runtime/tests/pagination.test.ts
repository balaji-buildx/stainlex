// Unit tests of the pagination helper, `AbstractPage` and `PagePromise`, for an SDK that has pages. The
// tests use a page class of their own, a cursor page over a `data` array, so they do not depend on which
// page classes this SDK's config declares (the generated page classes are covered by the pagination
// acceptance specs). Every request goes to an injected `fetch`.

// @stainlex-slot testClientImport
import StainlexClient from '../src/client';
// @stainlex-slot-end
import { StainlexError } from '../src/core/error';
import { AbstractPage, type PageRequestOptions } from '../src/core/pagination';
import type { RequestInfo } from '../src/internal/builtin-types';

type Options = NonNullable<ConstructorParameters<typeof StainlexClient>[0]>;

/** One item of the test pages. */
interface IItem {
  id: string;
}

/** The body of a test page: its items, and the cursor of the next page when there is one. */
interface IPageBody {
  data: IItem[];
  next: string | null;
}

/** The options a client needs to be built, with sample values. */
const requiredOptions: Options = {
  // @stainlex-slot testClientOptions
  apiKey: 'My API Key',
  // @stainlex-slot-end
};

const isPageBody = (body: unknown): body is IPageBody =>
  typeof body === 'object' && body !== null && 'data' in body && 'next' in body;

/** A cursor page: the next page is requested with the `cursor` query parameter. */
class CursorPage extends AbstractPage<IItem> {
  private readBody(): IPageBody {
    return isPageBody(this.body) ? this.body : { data: [], next: null };
  }

  getPaginatedItems(): IItem[] {
    return this.readBody().data;
  }

  nextPageRequestOptions(): PageRequestOptions | null {
    const { next } = this.readBody();
    return next === null ? null : { method: 'get', path: '/items', query: { cursor: next } };
  }
}

/** A client, and each URL it requested, in order. */
interface IPagedClient {
  client: StainlexClient;
  urls: string[];
}

/** Builds a client whose `fetch` answers with `bodies` in order, and records each URL requested. */
const pagedClient = (bodies: IPageBody[]): IPagedClient => {
  const urls: string[] = [];
  const fetch = (url: RequestInfo): Promise<Response> => {
    urls.push(new Request(url).url);
    return Promise.resolve(
      new Response(JSON.stringify(bodies[urls.length - 1] ?? { data: [], next: null }), {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  };
  const client = new StainlexClient({ ...requiredOptions, baseURL: 'http://localhost:5000/', fetch });
  return { client, urls };
};

const firstPage: IPageBody = { data: [{ id: 'a' }, { id: 'b' }], next: 'second' };
const lastPage: IPageBody = { data: [{ id: 'c' }], next: null };

describe('pagination helper', () => {
  test('a list call resolves to the first page', async () => {
    const { client } = pagedClient([firstPage]);

    const page = await client.getAPIList<IItem, CursorPage>('/items', CursorPage);

    expect(page.getPaginatedItems()).toEqual(firstPage.data);
    expect(page.hasNextPage()).toBe(true);
  });

  test('a list call takes a promise of options, as a multipart request body is built asynchronously (OA-TS client.ts:2034-2045, AN-TS client.ts:771-781)', async () => {
    const { client, urls } = pagedClient([firstPage]);
    const options = Promise.resolve({ query: { limit: 2 } });

    const page = await client.getAPIList<IItem, CursorPage>('/items', CursorPage, options);

    expect(page.getPaginatedItems()).toEqual(firstPage.data);
    expect(urls[0]).toContain('/items?limit=2');
  });

  test('a rejected promise of options rejects the list call without sending a request', async () => {
    const { client, urls } = pagedClient([firstPage]);

    await expect(
      client.getAPIList<IItem, CursorPage>('/items', CursorPage, Promise.reject(new Error('no body'))),
    ).rejects.toThrow('no body');
    expect(urls).toEqual([]);
  });

  test('getNextPage requests the next page with its cursor', async () => {
    const { client, urls } = pagedClient([firstPage, lastPage]);

    const page = await client.getAPIList<IItem, CursorPage>('/items', CursorPage);
    const nextPage = await page.getNextPage();

    expect(nextPage.getPaginatedItems()).toEqual(lastPage.data);
    expect(urls[1]).toContain('cursor=second');
  });

  test('iterating an unawaited list call walks every item of every page, in order', async () => {
    const { client, urls } = pagedClient([firstPage, lastPage]);
    const ids: string[] = [];

    for await (const item of client.getAPIList<IItem, CursorPage>('/items', CursorPage)) {
      ids.push(item.id);
    }

    expect(ids).toEqual(['a', 'b', 'c']);
    expect(urls).toHaveLength(2);
  });

  test('iterPages yields each page once', async () => {
    const { client } = pagedClient([firstPage, lastPage]);
    const page = await client.getAPIList<IItem, CursorPage>('/items', CursorPage);
    const pageSizes: number[] = [];

    for await (const each of page.iterPages()) {
      pageSizes.push(each.getPaginatedItems().length);
    }

    expect(pageSizes).toEqual([2, 1]);
  });

  test('the last page has no next page, and asking for one is an error', async () => {
    const { client } = pagedClient([lastPage]);

    const page = await client.getAPIList<IItem, CursorPage>('/items', CursorPage);

    expect(page.hasNextPage()).toBe(false);
    await expect(page.getNextPage()).rejects.toThrow(StainlexError);
  });

  test('a page with no items has no next page, even when it names a cursor', async () => {
    const { client } = pagedClient([{ data: [], next: 'more' }]);

    const page = await client.getAPIList<IItem, CursorPage>('/items', CursorPage);

    expect(page.hasNextPage()).toBe(false);
  });
});
