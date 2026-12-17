import { createHash } from 'node:crypto';

import type { IOutputFile } from '@stainlex/writer-kit';

import {
  postmanCollectionFileSuffix,
  postmanCollectionSchemaUrl,
  postmanEnvironmentFileSuffix,
  postmanIdNamespace,
} from '../constants/postman-identity.constant.js';
import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { IPostmanCollectionFilesInput } from '../interfaces/i-postman-collection-files-input.js';
import type { IPostmanEnvironment } from '../interfaces/i-postman-environment.js';
import type { IPostmanFolder, TPostmanItem } from '../interfaces/i-postman-folder.js';
import type { IPostmanRequestItem } from '../interfaces/i-postman-request-item.js';

/** The bytes of the namespace UUID, decoded once. */
const namespaceBytes = Buffer.from(postmanIdNamespace.replaceAll('-', ''), 'hex');

/**
 * Gives a collection its stable IDs and turns it into files (design §3.5, PC-7).
 *
 * @remarks
 * Every ID is a UUID version 5 (RFC 9562: SHA-1 over the namespace bytes then the key) of a key read from the
 * collection itself, so the same SDK always gets the same IDs and `push` can match items by ID. The assembler (1405)
 * must produce the collection in this shape:
 *
 * - the collection's key is `info.name`;
 * - a folder's key is its resource path: the names of the folder and its ancestor folders joined with `.`
 *   (`cards.transactions`);
 * - a request's key is its method path: the request item's `name`, already dotted (`cards.transactions.list`); a
 *   client method at the root has no folder and its name is just the method name;
 * - a saved response's key is its request's method path and its zero-based index in the request's `response` list.
 *
 * Each key is prefixed with its kind (`collection`, `folder`, `request`, `response`) so a root method and a folder
 * of one name never share an ID.
 */
export class PostmanIdentityService {
  /**
   * Sets `info._postman_id` and every folder, request and saved response `id`, and `info.schema`, in place.
   *
   * @param collection - a collection in the shape the class JSDoc describes; its folders and requests must be named.
   */
  applyStableIds(collection: IPostmanCollection): void {
    collection.info._postman_id = this.deriveId('collection', collection.info.name);
    collection.info.schema = postmanCollectionSchemaUrl;
    this.applyItemIds(collection.item, []);
  }

  /**
   * Serialises a collection and its environments: two-space JSON in the objects' key order, LF, one final newline.
   *
   * @param input - the collection (with its IDs applied) and the environments.
   * @returns the collection file first, then one file per environment in order, named
   *   `<slug>.postman_collection.json` and `<slug>.<environment slug>.postman_environment.json`.
   */
  toCollectionFiles(input: IPostmanCollectionFilesInput): IOutputFile[] {
    const slug = this.toSlug(input.collection.info.name);
    return [
      { path: `${slug}${postmanCollectionFileSuffix}`, content: this.toJson(input.collection) },
      ...input.environments.map((environment) => ({
        path: `${slug}.${this.toSlug(environment.name)}${postmanEnvironmentFileSuffix}`,
        content: this.toJson(environment),
      })),
    ];
  }

  private applyItemIds(items: TPostmanItem[], folderPath: string[]): void {
    for (const item of items) {
      if ('request' in item) {
        this.applyRequestIds(item);
      } else {
        this.applyFolderIds(item, folderPath);
      }
    }
  }

  private applyFolderIds(folder: IPostmanFolder, parentPath: string[]): void {
    const folderPath = [...parentPath, folder.name ?? ''];
    folder.id = this.deriveId('folder', folderPath.join('.'));
    this.applyItemIds(folder.item, folderPath);
  }

  private applyRequestIds(requestItem: IPostmanRequestItem): void {
    const methodPath = requestItem.name ?? '';
    requestItem.id = this.deriveId('request', methodPath);
    requestItem.response?.forEach((response, index) => {
      response.id = this.deriveId('response', `${methodPath}#${index}`);
    });
  }

  /**
   * Derives the stable ID of one key: the one UUID v5 derivation of the package, also used for environment IDs.
   *
   * @param kind - what the key names (`collection`, `folder`, `request`, `response`, `environment`), so keys of two
   *   kinds never share an ID.
   * @param key - the stable key.
   * @returns the UUID v5 of `<kind>:<key>` under the fixed namespace (RFC 9562 §5.5).
   */
  deriveId(kind: string, key: string): string {
    const digest = createHash('sha1').update(namespaceBytes).update(`${kind}:${key}`, 'utf8').digest();
    const bytes = digest.subarray(0, 16);
    bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x50, 6);
    bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8);
    const hex = bytes.toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  /** A name as a file-name part: lower case, every run of other characters one `-`, none at either end. */
  private toSlug(name: string): string {
    return name
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, '-')
      .replaceAll(/^-+|-+$/g, '');
  }

  private toJson(value: IPostmanCollection | IPostmanEnvironment): string {
    return `${JSON.stringify(value, null, 2)}\n`;
  }
}
