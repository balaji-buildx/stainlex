import { Ajv } from 'ajv';
import { describe, expect, it } from 'vitest';

import type { IPostmanRemoteCollection } from '../interfaces/i-postman-remote-collection.js';
import { postmanRemoteCollectionSchema } from './postman-remote-collection.schema.js';

describe('postmanRemoteCollectionSchema (F49, task 1402)', () => {
  const validate = new Ajv().compile<IPostmanRemoteCollection>(postmanRemoteCollectionSchema);

  it('accepts a remote collection, nested folders and extra fields included', () => {
    const remote = {
      info: {
        _postman_id: 'c1',
        uid: '1-c1',
        name: 'API',
        updatedAt: '2026-12-17T00:00:00Z',
        x: 1,
      },
      item: [
        {
          id: 'f1',
          name: 'cards',
          item: [{ id: 'r1', request: { method: 'GET', url: { path: ['cards'] } }, event: [] }],
        },
      ],
      variable: [{ key: 'baseUrl' }],
    };

    expect(validate(remote)).toBe(true);
  });

  it('refuses an item with no id, at any depth', () => {
    const remote = {
      info: { _postman_id: 'c1', name: 'API' },
      item: [{ id: 'f1', item: [{ name: 'orphan' }] }],
    };

    expect(validate(remote)).toBe(false);
    expect(validate.errors?.[0]?.instancePath).toBe('/item/0/item/0');
  });
});
