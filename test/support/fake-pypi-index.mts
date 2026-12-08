import { createHash } from 'node:crypto';

import type {
  IFakePypiFile,
  IFakePypiIndex,
  IRegistryReply,
} from './interfaces/i-registry-fakes.js';
import { parseMultipartForm } from './multipart-form.mts';
import { notFoundReply, startRegistryServer } from './registry-fake-server.mts';

/** Matches a PEP 503 project page and a served file. */
const projectPagePattern = /^\/simple\/(?<project>[^/]+)\/$/;
const filePattern = /^\/files\/(?<fileName>[^/]+)$/;

/**
 * Builds a plain-text refusal.
 *
 * @param body - the sentence the client prints.
 * @returns a `400` reply.
 */
function refusal(body: string): IRegistryReply {
  return { status: 400, contentType: 'text/plain', body };
}

/**
 * Normalises a project name as PEP 503 does.
 *
 * @param name - the name as written.
 * @returns lower-case, with each run of `-`, `_` and `.` as one `-`.
 */
function normaliseProjectName(name: string): string {
  return name.toLowerCase().replaceAll(/[-_.]+/g, '-');
}

/**
 * Takes one legacy-API upload.
 *
 * @param files - the files held; the accepted one is appended.
 * @param body - the multipart body.
 * @param contentType - the request's `Content-Type`, which carries the boundary.
 * @returns `200`; `400` for a missing file, a digest that does not match its bytes, or a file name
 *   already held (PyPI's own answer), with nothing changed.
 */
function accept(files: IFakePypiFile[], body: Buffer, contentType: string): IRegistryReply {
  const parts = parseMultipartForm(body, contentType);
  const field = (name: string): string =>
    parts.find((part) => part.name === name)?.content.toString('utf8') ?? '';
  const upload = parts.find((part) => part.name === 'content');
  if (upload?.fileName === undefined || upload.fileName === null) {
    return refusal('Upload needs a content file.');
  }
  const sha256 = createHash('sha256').update(upload.content).digest('hex');
  if (field('sha256_digest') !== sha256) {
    return refusal('The SHA-256 digest does not match.');
  }
  if (files.some((held) => held.fileName === upload.fileName)) {
    return refusal('File already exists.');
  }
  const { fileName, content } = upload;
  files.push({ name: field('name'), version: field('version'), fileName, sha256, content });
  return { status: 200, contentType: 'text/plain', body: 'OK' };
}

/**
 * Renders a PEP 503 project page.
 *
 * @param files - the files held.
 * @param project - the normalised project name.
 * @returns the page, one link per file with its `#sha256=` fragment; `404` when none is held.
 */
function renderProjectPage(files: readonly IFakePypiFile[], project: string): IRegistryReply {
  const held = files.filter((file) => normaliseProjectName(file.name) === project);
  if (held.length === 0) {
    return notFoundReply;
  }
  const links = held.map(
    (file) => `<a href="/files/${file.fileName}#sha256=${file.sha256}">${file.fileName}</a>`,
  );
  return {
    status: 200,
    contentType: 'text/html',
    body: `<!DOCTYPE html><html><body>${links.join('\n')}</body></html>`,
  };
}

/**
 * Answers a `GET`.
 *
 * @param files - the files held.
 * @param path - the request path, without its query.
 * @returns the project page, the file's bytes, or `404`.
 */
function answerGet(files: readonly IFakePypiFile[], path: string): IRegistryReply {
  const project = projectPagePattern.exec(path)?.groups?.project;
  if (project !== undefined) {
    return renderProjectPage(files, normaliseProjectName(project));
  }
  const served = files.find((file) => file.fileName === filePattern.exec(path)?.groups?.fileName);
  return served === undefined
    ? notFoundReply
    : { status: 200, contentType: 'application/octet-stream', body: served.content };
}

/**
 * Starts the fake PyPI: the legacy upload endpoint and a PEP 503 index, with the files served back.
 *
 * @returns the started fake.
 * @remarks
 * Served routes, as spike 554 settled them against uv 0.8.3:
 * - `POST /legacy/` takes a multipart upload with `name`, `version`, `sha256_digest` and `content`
 *   fields, and answers `200`. A file name already held is refused with `400`, as PyPI does, and
 *   nothing changes. The declared digest is checked against the bytes (`400` on a mismatch);
 * - `GET /simple/<project>/` is the PEP 503 page for the normalised project name, `404` for a
 *   project with no upload;
 * - `GET /files/<file name>` is the bytes, which is what `pip download` fetches.
 *
 * The `Authorization` header is recorded but not enforced.
 */
export async function startFakePypiIndex(): Promise<IFakePypiIndex> {
  const files: IFakePypiFile[] = [];
  const registry = await startRegistryServer((method, target, body, contentType) => {
    const path = target.split('?')[0] ?? '';
    if (method === 'POST' && path === '/legacy/') {
      return accept(files, body, contentType);
    }
    return method === 'GET' ? answerGet(files, path) : notFoundReply;
  });
  return {
    ...registry,
    publishUrl: `${registry.origin}/legacy/`,
    indexUrl: `${registry.origin}/simple/`,
    files,
  };
}
