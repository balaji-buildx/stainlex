import type { JSONSchemaType } from 'ajv';

import type {
  IPostmanRemoteCollection,
  IPostmanRemoteInfo,
  IPostmanRemoteItem,
  IPostmanRemoteRequest,
  IPostmanRemoteUrl,
} from '../interfaces/i-postman-remote-collection.js';

/** The URL of a remote request. */
const remoteUrlSchema: JSONSchemaType<IPostmanRemoteUrl> = {
  type: 'object',
  required: [],
  properties: { path: { type: 'array', items: { type: 'string' }, nullable: true } },
};

/** The request of a remote item. */
const remoteRequestSchema: JSONSchemaType<IPostmanRemoteRequest> = {
  type: 'object',
  required: [],
  properties: {
    method: { type: 'string', nullable: true },
    url: { ...remoteUrlSchema, nullable: true },
  },
};

/** Where the root schema keeps the item schema, for a folder's children to refer to. */
const remoteItemPointer = '#/properties/item/items';

/** One remote item, a folder or a request; a folder's children are checked by a `$ref` back to the root's item schema. */
const remoteItemSchema: JSONSchemaType<IPostmanRemoteItem> = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'string', minLength: 1 },
    name: { type: 'string', nullable: true },
    item: {
      type: 'array',
      // `type` and `required` repeat the item schema only so the `$ref` satisfies `JSONSchemaType`, which wants them.
      items: { type: 'object', required: ['id'], $ref: remoteItemPointer },
      nullable: true,
    },
    request: { ...remoteRequestSchema, nullable: true },
  },
};

/** The remote collection's `info`. */
const remoteInfoSchema: JSONSchemaType<IPostmanRemoteInfo> = {
  type: 'object',
  required: ['_postman_id', 'name'],
  properties: {
    _postman_id: { type: 'string', minLength: 1 },
    uid: { type: 'string', nullable: true },
    name: { type: 'string' },
    updatedAt: { type: 'string', nullable: true },
  },
};

/**
 * The schema of the `collection` `GET /collections/{id}` returns, narrowed to what push's merge reads (design 2,
 * §5.1). Extra properties are allowed and kept; compile it with `ajv.compile<IPostmanRemoteCollection>`.
 */
export const postmanRemoteCollectionSchema: JSONSchemaType<IPostmanRemoteCollection> = {
  type: 'object',
  required: ['info', 'item'],
  properties: {
    info: remoteInfoSchema,
    item: { type: 'array', items: remoteItemSchema },
  },
};
