import type { SchemaObject } from 'ajv';

/** A list of objects: the remote's scripts, variables and saved responses, carried over as they are. */
const objectListSchema: SchemaObject = { type: 'array', items: { type: 'object' } };

/** A list of scripts: each names when it runs. */
const eventListSchema: SchemaObject = {
  type: 'array',
  items: { type: 'object', required: ['listen'], properties: { listen: { type: 'string' } } },
};

/** An auth block, or `null` for none. */
const authSchema: SchemaObject = { type: ['object', 'null'] };

/** The URL of a remote request: the path the merge keys it by. */
const remoteUrlSchema: SchemaObject = {
  type: 'object',
  properties: { path: { type: 'array', items: { type: 'string' } } },
};

/** The request of a remote item: its verb and URL key it, the rest is compared and carried over as it is. */
const remoteRequestSchema: SchemaObject = {
  type: 'object',
  properties: { method: { type: 'string' }, url: remoteUrlSchema, auth: authSchema },
};

/** Where the root schema keeps the item schema, for a folder's children to refer to. */
const remoteItemPointer = '#/properties/item/items';

/** One remote item, a folder or a request; a folder's children are checked by a `$ref` back to the root's item schema. */
const remoteItemSchema: SchemaObject = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'string', minLength: 1 },
    name: { type: 'string' },
    variable: objectListSchema,
    event: eventListSchema,
    item: { type: 'array', items: { $ref: remoteItemPointer } },
    request: remoteRequestSchema,
    response: objectListSchema,
    auth: authSchema,
  },
};

/** The remote collection's `info`. */
const remoteInfoSchema: SchemaObject = {
  type: 'object',
  required: ['_postman_id', 'name'],
  properties: {
    _postman_id: { type: 'string', minLength: 1 },
    uid: { type: 'string' },
    name: { type: 'string' },
    schema: { type: 'string' },
    updatedAt: { type: 'string' },
  },
};

/**
 * The schema of the `collection` `GET /collections/{id}` returns, narrowed to what push's merge reads (design 2,
 * §5.1, §6). Extra properties are allowed and kept; compile it with `ajv.compile<IPostmanRemoteCollection>`.
 *
 * @remarks
 * Typed `SchemaObject`, not `JSONSchemaType`, which cannot type the `JsonValue` fields (descriptions, headers,
 * bodies) the merge carries over, as in the `monitor` package. The fields the merge reads structurally (IDs, names,
 * the verb and path, the lists) are checked for their kind; a description, a header or a body is any JSON value.
 */
export const postmanRemoteCollectionSchema: SchemaObject = {
  type: 'object',
  required: ['info', 'item'],
  properties: {
    info: remoteInfoSchema,
    item: { type: 'array', items: remoteItemSchema },
    event: eventListSchema,
    variable: objectListSchema,
    auth: authSchema,
  },
};
