import { gunzipSync } from 'node:zlib';

import type {
  IFakeNpmPackument,
  IFakeNpmPublishBody,
  IFakeNpmRegistry,
  IRegistryReply,
} from './interfaces/i-registry-fakes.js';
import { notFoundReply, startRegistryServer, toJsonReply } from './registry-fake-server.mts';

/** The status the real registry answers a publish of an existing version with. */
const conflictStatus = 403;

/** Matches the dist-tags routes: `/-/package/<name>/dist-tags` and `.../dist-tags/<tag>`. */
const distTagsPattern = /^\/-\/package\/(?<name>.+)\/dist-tags(?:\/(?<tag>[^/]+))?$/;

type Packuments = Map<string, IFakeNpmPackument>;

/** The tar entry npm packs a package's shrinkwrap as. */
const shrinkwrapEntryName = 'package/npm-shrinkwrap.json';

/** The size of a tar block, and of an entry's header. */
const tarBlockSize = 512;

/**
 * Tells whether a gzipped tar holds the shrinkwrap, by walking its entry headers.
 *
 * @param tarball - the `.tgz` bytes `npm publish` attached.
 * @returns `true` when an entry is named `package/npm-shrinkwrap.json`.
 */
function holdsShrinkwrap(tarball: Buffer): boolean {
  const tar = gunzipSync(tarball);
  let offset = 0;
  while (offset + tarBlockSize <= tar.length && tar[offset] !== 0) {
    const nameField = tar.subarray(offset, offset + 100);
    const nameEnd = nameField.indexOf(0);
    const name = nameField.toString('utf8', 0, nameEnd === -1 ? nameField.length : nameEnd);
    if (name === shrinkwrapEntryName) {
      return true;
    }
    const size = Number.parseInt(tar.toString('ascii', offset + 124, offset + 136), 8);
    offset += tarBlockSize + Math.ceil(size / tarBlockSize) * tarBlockSize;
  }
  return false;
}

/**
 * Marks each published version `_hasShrinkwrap`, as registry.npmjs.org does at publish: npm honours a
 * dependency's shrinkwrap only when the packument says so.
 *
 * @param incoming - the PUT body, with its attached tarballs.
 * @returns the versions with the flag set from their tarball.
 */
function flagShrinkwraps(incoming: IFakeNpmPublishBody): IFakeNpmPackument['versions'] {
  return Object.fromEntries(
    Object.entries(incoming.versions).map(([version, manifest]) => {
      const attachment = Object.entries(incoming._attachments).find(([fileName]) =>
        fileName.endsWith(`-${version}.tgz`),
      )?.[1];
      const hasShrinkwrap =
        attachment !== undefined && holdsShrinkwrap(Buffer.from(attachment.data, 'base64'));
      return [version, { ...manifest, _hasShrinkwrap: hasShrinkwrap }];
    }),
  );
}

/**
 * Stores a published packument, refusing any version the registry already holds.
 *
 * @param packuments - what the registry holds.
 * @param name - the package name.
 * @param body - the published packument as JSON.
 * @returns `200`, or `403` naming the repeated versions with nothing changed.
 */
function publish(packuments: Packuments, name: string, body: Buffer): IRegistryReply {
  const incoming = JSON.parse(body.toString('utf8')) as IFakeNpmPublishBody;
  const held = packuments.get(name);
  const repeated = Object.keys(incoming.versions).filter(
    (version) => held?.versions[version] !== undefined,
  );
  if (repeated.length > 0) {
    return toJsonReply(conflictStatus, {
      error: `You cannot publish over the previously published versions: ${repeated.join(', ')}.`,
    });
  }
  packuments.set(name, {
    name,
    versions: { ...held?.versions, ...flagShrinkwraps(incoming) },
    'dist-tags': { ...held?.['dist-tags'], ...incoming['dist-tags'] },
  });
  return toJsonReply(200, { ok: true });
}

/**
 * Points a dist-tag at a published version.
 *
 * @param packuments - what the registry holds.
 * @param name - the package name.
 * @param tag - the tag.
 * @param body - the version, as a JSON string.
 * @returns `200`, or `404` when that version was never published.
 */
function moveTag(packuments: Packuments, name: string, tag: string, body: Buffer): IRegistryReply {
  const held = packuments.get(name);
  const version = JSON.parse(body.toString('utf8')) as string;
  if (held?.versions[version] === undefined) {
    return toJsonReply(404, { error: 'version not found' });
  }
  packuments.set(name, { ...held, 'dist-tags': { ...held['dist-tags'], [tag]: version } });
  return toJsonReply(200, { ok: true });
}

/**
 * Answers the dist-tags routes.
 *
 * @param packuments - what the registry holds.
 * @param route - the matched route's package name and optional tag.
 * @param method - the HTTP method.
 * @param body - the request body.
 * @returns the reply.
 */
function answerDistTags(
  packuments: Packuments,
  route: { name?: string; tag?: string },
  method: string,
  body: Buffer,
): IRegistryReply {
  const name = route.name ?? '';
  if (method === 'PUT' && route.tag !== undefined) {
    return moveTag(packuments, name, route.tag, body);
  }
  const tags = packuments.get(name)?.['dist-tags'];
  return tags === undefined ? notFoundReply : toJsonReply(200, tags);
}

/**
 * Starts the fake npm registry: the subset `npm publish`, `npm dist-tag` and `npm view` call.
 *
 * @returns the started fake.
 * @remarks
 * Served routes, as spike 554 settled them against npm 11.19.1:
 * - `PUT /<name>` publishes the packument in the body, tarball attachments dropped, each version marked
 *   `_hasShrinkwrap` from whether its tarball holds `npm-shrinkwrap.json`, as npmjs does. A version the
 *   registry already holds is refused with `403` and nothing changes, as the real registry does;
 * - `GET /<name>` is the packument, `404` before any publish;
 * - `GET /-/package/<name>/dist-tags` lists the tags; `PUT .../dist-tags/<tag>` points one at a
 *   published version (`404` for an unpublished one).
 *
 * The `Authorization` header is recorded but not enforced.
 */
export async function startFakeNpmRegistry(): Promise<IFakeNpmRegistry> {
  const packuments: Packuments = new Map();
  const registry = await startRegistryServer((method, target, body) => {
    const path = decodeURIComponent(target.split('?')[0] ?? '');
    const tagRoute = distTagsPattern.exec(path)?.groups;
    if (tagRoute !== undefined) {
      return answerDistTags(packuments, tagRoute, method, body);
    }
    const name = path.slice(1);
    if (method === 'PUT') {
      return publish(packuments, name, body);
    }
    const held = packuments.get(name);
    return held === undefined ? notFoundReply : toJsonReply(200, held);
  });
  return { ...registry, readPackument: (name) => packuments.get(name) };
}
