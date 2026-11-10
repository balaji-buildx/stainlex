// A tiny SDK for the surface extractor's spec (test/parity/surface-extractor.spec.ts).
// Its shapes copy the forms a Stainless-generated SDK ships in its declaration files.

export interface ClientOptions {
    apiKey?: string | ApiKeySetter | null | undefined;
    baseURL?: string|null;
    timeout?: number | undefined;
}

export type ApiKeySetter = () => Promise<string>;

export declare class BaseClient {
    #private;
    apiKey: string | null;
    private secret;
    protected authHeaders(): Record<string, string>;
    constructor({ apiKey, ...rest }?: ClientOptions);
    withOptions(options: Partial<ClientOptions>): this;
    static DEFAULT_TIMEOUT: number;
}

export declare namespace Pagination {
    class Page<Item> {
        data: Item[];
        hasNextPage(): boolean;
        [Symbol.asyncIterator](): AsyncIterator<Item>;
    }
    interface PageResponse<Item> {
        data: Item[];
    }
}

export interface Owner {
    name: string;
}

export interface Item {
    id: string;
    tags: string[];
    owner: Owner | null;
    kind: 'b' | "a";
}

export interface ItemRetrieveParams {
    expand?: Array<string>;
}

export type RequestOptions = {
    timeout?: number;
    signal?: AbortSignal | null;
};

export declare class Items {
    retrieve(itemID: string, params?: ItemRetrieveParams | null | undefined, options?: RequestOptions): Promise<Item>;
    stream(itemID: string): Promise<Item>;
    stream(itemID: string, ...flags: string[]): Promise<Pagination.Page<Item>>;
}

export declare namespace Items {
    export { type Item as Item, type ItemRetrieveParams as ItemRetrieveParams };
}

export declare class Client extends BaseClient {
    items: Items;
    static NestedHelper: typeof BaseClient;
}

export declare namespace Client {
    export import Page = Pagination.Page;
    export { Items as Items, Items as ItemsResource, type Item as Item };
    export type ClientRequestOptions = RequestOptions;
    export type ItemPage = Pagination.Page<Item>;
    export type PageResponse<Item> = Pagination.PageResponse<Item>;
    export type Swapped<Key, Value> = Map<Value, Key>;
    export type Constrained<Item extends string> = Pagination.PageResponse<Item>;
    export type Defaulted<Item = string> = Pagination.PageResponse<Item>;
}

export declare function toFile(value: string | Blob, name?: string): Promise<File>;

export declare namespace Alpha {
    interface Params {
        a: string;
    }
}

export declare namespace Beta {
    interface Params {
        b: string;
    }
}

export interface UsesParams {
    alpha: Alpha.Params;
    beta: Beta.Params;
    owner: Owner;
}

export interface Metadata {
    readonly version: number;
    [key: string]: unknown;
    (input: string): boolean;
    new (seed: number): Metadata;
}

export interface Shapes {
    record: { [key: string]: number };
    quoted: { 'a': string; "b-c": number; readonly d: boolean };
    frozen: readonly string[];
    keys: keyof (Item | Owner);
    callback: (value: string, index?: number) => void;
}

export declare namespace Cycle {
    export import Self = Cycle;
    const marker: number;
}

export declare const marker: unique symbol;

export interface Keyed {
    [marker]: string;
}
