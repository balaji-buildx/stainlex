/** The `info` of a collection as `GET /collections/{id}` returns it: the fields push's merge reads. */
export interface IPostmanRemoteInfo {
  /** The collection's ID inside its owner's scope. */
  _postman_id: string;
  /** The collection's UID, `<ownerId>-<id>`. */
  uid?: string;
  /** The collection's name. */
  name: string;
  /** When Postman last changed it, as an ISO 8601 instant. */
  updatedAt?: string;
}

/** The URL of a remote request: the path the merge keys it by. */
export interface IPostmanRemoteUrl {
  /** The path segments. */
  path?: string[];
}

/** The request of a remote item: the two fields the merge keys a request by (design 2, §6). */
export interface IPostmanRemoteRequest {
  /** The HTTP method. */
  method?: string;
  /** The URL, in parts. */
  url?: IPostmanRemoteUrl;
}

/** A remote item: a folder, with its children, or a request, with its request. */
export interface IPostmanRemoteItem {
  /** The item's Postman ID. */
  id: string;
  /** The item's name. */
  name?: string;
  /** The folder's children; absent on a request. */
  item?: IPostmanRemoteItem[];
  /** The request; absent on a folder. */
  request?: IPostmanRemoteRequest;
}

/**
 * The `collection` of `GET /collections/{id}` narrowed to what push's merge reads (design 2, §5.1 step 3).
 *
 * @remarks
 * Ajv does not strip what the schema does not name, so every other field (scripts, variables, saved responses)
 * stays on the parsed object for the merge to carry over as it is.
 */
export interface IPostmanRemoteCollection {
  /** The collection's identity. */
  info: IPostmanRemoteInfo;
  /** The folders and requests, in order. */
  item: IPostmanRemoteItem[];
}
