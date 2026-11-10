// A static member and a type-only namespace export share one name, as Anthropic's error classes do.
declare class NotFoundErrorClass {
  status: number;
}

export interface NotFoundErrorBody {
  type: 'not_found_error';
}

export declare class Client {
  static NotFoundError: typeof NotFoundErrorClass;
}

export declare namespace Client {
  export type NotFoundError = NotFoundErrorBody;
}
