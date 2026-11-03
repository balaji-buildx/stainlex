import { StainlexError } from './error';
import { APIPromise } from './api-promise';
import {
  defaultParseResponse,
  type APIResponseProps,
  type FinalRequestOptions,
} from '../internal/request-options';
import { type StainlexClient } from '../client';

export type PageRequestOptions = Pick<FinalRequestOptions, 'query' | 'headers' | 'body' | 'path' | 'method'>;

/**
 * How a page class is constructed: from the client, the response, its parsed body and the options it
 * was requested with.
 */
export type PageConstructor<PageClass> = new (
  client: StainlexClient,
  response: Response,
  body: unknown,
  options: FinalRequestOptions,
) => PageClass;

export abstract class AbstractPage<Item> implements AsyncIterable<Item> {
  #client: StainlexClient;
  protected options: FinalRequestOptions;

  protected response: Response;
  protected body: unknown;

  constructor(client: StainlexClient, response: Response, body: unknown, options: FinalRequestOptions) {
    this.#client = client;
    this.options = options;
    this.response = response;
    this.body = body;
  }

  abstract nextPageRequestOptions(): PageRequestOptions | null;

  abstract getPaginatedItems(): Item[];

  hasNextPage(): boolean {
    const items = this.getPaginatedItems();
    if (items.length === 0) return false;
    return this.nextPageRequestOptions() !== null;
  }

  async getNextPage(): Promise<this> {
    const nextOptions = this.nextPageRequestOptions();
    if (nextOptions === null) {
      throw new StainlexError(
        'No next page expected; please check `.hasNextPage()` before calling `.getNextPage()`.',
      );
    }

    return this.#client.requestAPIList(this.constructor as PageConstructor<this>, nextOptions);
  }

  async *iterPages(): AsyncGenerator<this> {
    yield this;
    let page = this.hasNextPage() ? await this.getNextPage() : null;
    while (page !== null) {
      yield page;
      page = page.hasNextPage() ? await page.getNextPage() : null;
    }
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<Item> {
    for await (const page of this.iterPages()) {
      for (const item of page.getPaginatedItems()) {
        yield item;
      }
    }
  }
}

/**
 * This subclass of Promise will resolve to an instantiated Page once the request completes.
 *
 * It also implements AsyncIterable to allow auto-paginating iteration on an unawaited list call, eg:
 *
 *    for await (const item of client.items.list()) {
 *      console.log(item)
 *    }
 */
export class PagePromise<
  PageClass extends AbstractPage<Item>,
  Item = ReturnType<PageClass['getPaginatedItems']>[number],
>
  extends APIPromise<PageClass>
  implements AsyncIterable<Item>
{
  /**
   * `then`, `catch` and `finally` build plain promises: their executor is not a request, so they
   * cannot build a `PagePromise`.
   */
  static override get [Symbol.species](): PromiseConstructor {
    return Promise;
  }

  constructor(client: StainlexClient, request: Promise<APIResponseProps>, Page: PageConstructor<PageClass>) {
    super((resolve, reject) => {
      request
        .then(
          async (props) => new Page(client, props.response, await defaultParseResponse(props), props.options),
        )
        .then(resolve, reject);
    });
  }

  /**
   * Allow auto-paginating iteration on an unawaited list call, eg:
   *
   *    for await (const item of client.items.list()) {
   *      console.log(item)
   *    }
   */
  async *[Symbol.asyncIterator](): AsyncGenerator<Item> {
    const page = await this;
    for await (const item of page) {
      yield item;
    }
  }
}
