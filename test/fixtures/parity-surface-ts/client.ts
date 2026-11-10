// A tiny SDK written as source, for the surface extractor's spec: its emitted declarations must give
// the same surface model as the source, though the source leaves several types to inference.

export interface ClientOptions {
  apiKey?: string | null | undefined;
  timeout?: number;
}

export interface Item {
  id: string;
  tags: string[];
}

export class Items {
  retrieve(itemID: string, options?: ClientOptions): Promise<Item> {
    return Promise.resolve({ id: itemID, tags: options === undefined ? [] : ['optioned'] });
  }

  stream(itemID: string): Promise<Item>;
  stream(itemID: string, ...flags: string[]): Promise<Item[]>;
  stream(itemID: string, ...flags: string[]): Promise<Item | Item[]> {
    return Promise.resolve(flags.length === 0 ? { id: itemID, tags: [] } : []);
  }

  count() {
    return 1;
  }
}

export namespace Items {
  export type ItemAlias = Item;
}

export class Client {
  apiKey: string | null;
  items = new Items();
  #secret = 0;

  constructor({ apiKey = null }: ClientOptions = {}) {
    this.apiKey = apiKey;
  }

  get label() {
    return `client ${String(this.#secret)}`;
  }
}

export namespace Client {
  export type Options = ClientOptions;
  export import ItemsResource = Items;
}
