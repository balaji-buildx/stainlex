// The generated side of the surface diff's spec: the reference with known differences, printed in
// other but equal forms (parameter names, whitespace, union order, Array<T>, a renaming alias).

export interface Owner {
    name: string;
}

interface ItemShape {
    id: string;
    tags: Array<string>;
    kind: "b"|"a";
    owner: Owner;
    limit: number;
}

export type Item = ItemShape;

declare class Thing {
    value: number;
}

export type { Thing };

export interface RequestOptions {
    timeout?: number;
}

export declare class Items {
    retrieve(id: string, requestOptions?: RequestOptions): Promise<Item>;
    stream(id: string): Promise<Item>;
    stream(id: string, flag: boolean): Promise<number>;
}

export interface ClientOptions {
    apiKey?: string | null;
}

export declare class Client {
    items: Items;
    constructor(options?: ClientOptions);
}

export { Client as default };
