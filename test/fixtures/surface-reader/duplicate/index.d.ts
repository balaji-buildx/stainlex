// A resource method and a namespace function reach one path, `Client.items.retrieve`.
declare class Items {
  retrieve(id: string): string;
}

declare class Client {
  items: Items;
}

declare namespace Client {
  export namespace items {
    export function retrieve(id: string): string;
  }
}

export default Client;
export { Client };
