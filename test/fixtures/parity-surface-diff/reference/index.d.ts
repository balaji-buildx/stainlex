// The reference side of the surface diff's spec (test/parity/surface-diff.spec.ts).

export interface Owner {
    name: string;
}

export interface Item {
    id: string;
    tags: string[];
    kind: 'a' | 'b';
    owner: Owner | null;
    limit?: number;
}

export interface Removed {
    gone: boolean;
}

export declare class Thing {
    value: number;
}

export interface RequestOptions {
    timeout?: number;
}

export declare class Items {
    retrieve(itemID: string, options?: RequestOptions): Promise<Item>;
    list(options?: RequestOptions): Promise<Item[]>;
    stream(itemID: string): Promise<Item>;
    stream(itemID: string, flag: boolean): Promise<string>;
}

export interface ClientOptions {
    apiKey?: string | null;
}

export declare class Client {
    items: Items;
    constructor(options?: ClientOptions);
}

export { Client as default };
