import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';

import type { JsonValue } from '@stainlex/config';
import type { ISpecLocation } from '@stainlex/diagnostics';

import { remoteReference } from '../constants/spec-version.constant.js';
import { RemoteFetchFailedException } from '../exceptions/remote-fetch-failed.exception.js';
import type { IBundleContext } from '../interfaces/i-bundle-context.js';
import type { IBundleRun } from '../interfaces/i-bundle-run.js';
import type { ILoadedSpecFile } from '../interfaces/i-loaded-spec-file.js';
import type { IParsedSpec } from '../interfaces/i-parsed-spec.js';
import type { IReferenceTarget } from '../interfaces/i-reference-target.js';
import type { IReferenceTargetParts } from '../interfaces/i-reference-target-parts.js';
import type { IRemoteDocument } from '../interfaces/i-remote-document.js';

/**
 * Finds the node a `$ref` reaches while a spec is bundled, reading or fetching each document it
 * names once.
 *
 * @remarks
 * - A local file is known by its real path, lower-cased on Windows, so `./a.yaml`, `a.yaml` and
 *   `schemas/../a.yaml` are one file (F1).
 * - A local file outside the root spec's boundary (its repository, else its directory) is
 *   `Schema/ExternalReference` at the `$ref` and is never read (D51).
 * - A remote document is known by its URL without the fragment. It is fetched only under
 *   `--allow-remote-refs`; without it, an `http(s)` reference is `Schema/ExternalReference` at
 *   the `$ref` and nothing is fetched (D35, P8).
 * - Every reference inside a remote document, relative or not, resolves as a URL against the URL
 *   the document was finally served from (RFC 3986 §5.1.3), never against the local disk, and
 *   only an `https:` result is fetched. Its identity and locations keep the URL asked for.
 */
export class ReferenceTargetService {
  /**
   * @param parts - the parser, the pointer and diagnostic services, the remote fetcher and the
   *   local reference boundary.
   */
  constructor(private readonly parts: IReferenceTargetParts) {}

  /**
   * Describes an already parsed file the way a referenced one is kept.
   *
   * @param path - the path the file was read from.
   * @param parsed - the file parsed.
   * @returns the loaded file, its data narrowed to plain JSON.
   * @throws Error when the parsed data holds a value JSON cannot, which would be a parser fault.
   */
  toLoadedFile(path: string, parsed: IParsedSpec): ILoadedSpecFile {
    if (!this.isJsonValue(parsed.data)) {
      throw new Error(`the parsed spec file ${path} holds a value JSON cannot`);
    }
    return {
      key: this.toFileKey(path),
      path,
      file: path.split(sep).join('/'),
      data: parsed.data,
      positions: parsed.positions,
      keyOrder: parsed.keyOrder,
    };
  }

  /**
   * Finds the node a reference reaches, reading or fetching its document on first use.
   *
   * @param reference - the `$ref` value: a relative file, a URL, a `#` fragment, or a document
   *   with a fragment.
   * @param context - where the `$ref` sits. A file in it resolves against the referring file's
   *   directory, or its URL for a remote one, and a bare `#` fragment points into the referring
   *   file.
   * @param run - the bundle's state, which keeps every file read and the load's remote scope.
   * @returns the target, or `null` when it is not followed. A missing local file or node is
   *   `OAS/ReferenceNotFound`, and a local file outside the boundary or a remote document not
   *   fetched is `Schema/ExternalReference`, at the `$ref`, in the referring file.
   * @throws PipelineStoppedException when a local referenced file is not well-formed YAML or JSON.
   */
  async resolveTarget(
    reference: string,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<IReferenceTarget | null> {
    const [filePart, fragment] = this.splitReference(reference);
    const file =
      filePart === '' ? context.file : await this.loadDocument(reference, filePart, context, run);
    if (file === null) {
      return null;
    }
    const segments = this.parseFragment(fragment);
    const node = segments === null ? undefined : this.walk(file.data, segments);
    if (segments === null || node === undefined) {
      return this.reportNotFound(
        context,
        run,
        `The reference '${reference}' points at nothing in ${file.file}.`,
      );
    }
    return {
      file,
      segments,
      node,
      key: `${file.key}#${this.parts.specPointerService.format(segments)}`,
    };
  }

  /**
   * Writes the reference a target that could not be found is left with: the file it named,
   * relative to the root's directory, or the absolute URL of a remote document, so it can never
   * be read as one of the root's own `#` references.
   *
   * @param reference - the `$ref` value as written.
   * @param context - where the `$ref` sits. A bare `#` fragment names the referring file itself.
   * @param run - the bundle's state.
   * @returns the `/`-separated reference.
   */
  toUnresolvedReference(reference: string, context: IBundleContext, run: IBundleRun): string {
    const [filePart, fragment] = this.splitReference(reference);
    if (this.isRemote(filePart, context)) {
      const url = filePart === '' ? context.file.file : this.resolveLocation(filePart, context);
      return fragment === '' ? url : `${url}#${fragment}`;
    }
    const location = filePart === '' ? context.file.path : this.resolveLocation(filePart, context);
    const file = relative(dirname(run.rootFile.path), location).split(sep).join('/');
    return fragment === '' ? file : `${file}#${fragment}`;
  }

  /**
   * Whether a JSON value is an array. `Array.isArray` alone does not narrow a read-only array out
   * of a union, so the bundler and the walk share this guard.
   *
   * @param value - the value.
   * @returns the narrowing.
   */
  isJsonArray(value: JsonValue): value is readonly JsonValue[] {
    return Array.isArray(value);
  }

  /**
   * Finds the position of the `$ref` key a context sits on, in the referring file's own index.
   *
   * @param context - where the `$ref` sits.
   * @returns the closest known location.
   */
  locateReference(context: IBundleContext): ISpecLocation | null {
    return this.parts.specPointerService.locateNearest(
      context.file.positions,
      this.parts.specPointerService.format([...context.sourceSegments, '$ref']),
    );
  }

  private reportNotFound(context: IBundleContext, run: IBundleRun, message: string): null {
    this.parts.specDiagnosticService.reportReferenceNotFound(
      run.collector,
      { spec: this.locateReference(context), config: null },
      message,
    );
    return null;
  }

  /**
   * Splits a reference into its file part and its fragment, either of which may be empty.
   */
  private splitReference(reference: string): readonly [string, string] {
    const hashIndex = reference.indexOf('#');
    return hashIndex === -1
      ? [reference, '']
      : [reference.slice(0, hashIndex), reference.slice(hashIndex + 1)];
  }

  /**
   * Loads the document a reference's file part names, reporting at the `$ref` when it cannot.
   */
  private async loadDocument(
    reference: string,
    filePart: string,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<ILoadedSpecFile | null> {
    const location = this.resolveLocation(filePart, context);
    if (this.isRemote(filePart, context)) {
      return this.loadRemoteDocument(reference, location, context, run);
    }
    if (!this.parts.referenceBoundaryService.contains(run.referenceBoundary, location)) {
      const boundary = run.referenceBoundary.isRepository
        ? 'the repository that holds the root spec'
        : "the root spec's directory, which no repository holds";
      return this.reportExternalReference(
        context,
        run,
        `The reference '${reference}' points at a file outside ${boundary}, so it is not read.`,
      );
    }
    return (
      this.loadReferencedFile(location, run) ??
      this.reportNotFound(
        context,
        run,
        `The reference '${reference}' points at a file that does not exist or cannot be read.`,
      )
    );
  }

  /**
   * Whether a reference's file part names a remote document: it is an `http(s)` URL, or it sits
   * in a remote document, where every reference is a URL.
   */
  private isRemote(filePart: string, context: IBundleContext): boolean {
    return this.isRemoteFile(context.file) || remoteReference.test(filePart);
  }

  private isRemoteFile(file: ILoadedSpecFile): boolean {
    return remoteReference.test(file.path);
  }

  /**
   * Where a reference's file part points: a URL without its fragment for a remote document, else
   * a path resolved against the referring file's directory.
   */
  private resolveLocation(filePart: string, context: IBundleContext): string {
    if (!this.isRemote(filePart, context)) {
      return resolve(dirname(context.file.path), filePart);
    }
    try {
      const url = new URL(
        filePart,
        this.isRemoteFile(context.file) ? context.file.path : undefined,
      );
      url.hash = '';
      return url.href;
    } catch {
      return filePart;
    }
  }

  /**
   * Fetches and parses a remote document once per load, or reports why it is not followed.
   *
   * @remarks
   * A URL that is not well formed is kept as written; the fetcher refuses it like any URL that is
   * not `https:`, so it is reported here with the fetcher's reason.
   */
  private async loadRemoteDocument(
    reference: string,
    url: string,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<ILoadedSpecFile | null> {
    if (!run.loadScope.allowRemoteRefs) {
      return this.reportExternalReference(
        context,
        run,
        `The reference '${reference}' points at the remote document ${url}, which is fetched only with --allow-remote-refs.`,
      );
    }
    const loaded = run.filesByKey.get(url);
    if (loaded !== undefined) {
      return loaded;
    }
    try {
      return this.addRemoteDocument(await this.fetchOnce(url, run), run);
    } catch (error) {
      if (!(error instanceof RemoteFetchFailedException)) {
        throw error;
      }
      return this.reportExternalReference(
        context,
        run,
        `The reference '${reference}' cannot be followed: fetching ${error.url} failed because ${error.reason}.`,
      );
    }
  }

  /**
   * Starts a URL's fetch, or returns the one this load already started, failed ones included.
   */
  private fetchOnce(url: string, run: IBundleRun): Promise<IRemoteDocument> {
    const { fetchesByUrl } = run.loadScope;
    const fetching = fetchesByUrl.get(url) ?? this.parts.remoteDocumentFetcher.fetch(url);
    fetchesByUrl.set(url, fetching);
    return fetching;
  }

  /**
   * Parses a fetched document and records it as a source file of the bundle, in load order. It
   * is known and located by the URL asked for, and its `path`, the base of its relative
   * references, is the URL it was finally served from.
   *
   * @throws RemoteFetchFailedException when the body is not well-formed YAML or JSON.
   */
  private addRemoteDocument(document: IRemoteDocument, run: IBundleRun): ILoadedSpecFile {
    const loadedFile = {
      ...this.toLoadedFile(
        document.url,
        this.parts.specParserService.parseFetched(document.url, document.rawBytes, run.collector),
      ),
      path: document.finalUrl,
    };
    run.filesByKey.set(loadedFile.key, loadedFile);
    run.sourceFiles.push({ path: document.url, rawBytes: document.rawBytes, isRemote: true });
    run.positionsByFile.set(loadedFile.file, loadedFile.positions);
    return loadedFile;
  }

  private reportExternalReference(context: IBundleContext, run: IBundleRun, message: string): null {
    this.parts.specDiagnosticService.reportExternalReference(
      run.collector,
      this.locateReference(context),
      message,
    );
    return null;
  }

  /**
   * Reads and parses a referenced file, or returns the copy read before under another spelling.
   */
  private loadReferencedFile(path: string, run: IBundleRun): ILoadedSpecFile | null {
    const file = path.split(sep).join('/');
    run.loadScope.readPaths.push(file);
    if (!existsSync(path)) {
      return null;
    }
    const loaded = run.filesByKey.get(this.toFileKey(path));
    if (loaded !== undefined) {
      return loaded;
    }
    const rawBytes = this.readReferencedFile(path);
    if (rawBytes === null) {
      return null;
    }
    const loadedFile = this.toLoadedFile(
      path,
      this.parts.specParserService.parse(file, rawBytes, run.collector),
    );
    run.filesByKey.set(loadedFile.key, loadedFile);
    run.sourceFiles.push({ path, rawBytes, isRemote: false });
    run.positionsByFile.set(file, loadedFile.positions);
    return loadedFile;
  }

  /**
   * Reads a file's bytes, or `null` when the operating system refuses (a directory, no
   * permission): a reference to it is a finding about the user's spec, not a stainlex fault.
   */
  private readReferencedFile(path: string): Uint8Array | null {
    try {
      return readFileSync(path);
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error)) {
        throw error;
      }
      return null;
    }
  }

  /**
   * Names a file by identity, so two spellings of one path are one file.
   *
   * @param path - a file that exists, or a remote document's URL without its fragment.
   * @returns its real path, lower-cased on Windows, or the URL as it is.
   */
  toFileKey(path: string): string {
    return remoteReference.test(path)
      ? path
      : this.parts.referenceBoundaryService.toLocalFileKey(path);
  }

  /**
   * Percent-decodes a URI fragment and splits it as a JSON pointer.
   */
  private parseFragment(fragment: string): readonly string[] | null {
    try {
      return this.parts.specPointerService.parse(decodeURIComponent(fragment));
    } catch {
      return null;
    }
  }

  /**
   * Follows segments from a node. Only a node's own keys are followed, so a segment such as
   * `constructor` or `__proto__` finds nothing.
   */
  private walk(root: JsonValue, segments: readonly string[]): JsonValue | undefined {
    let node: JsonValue | undefined = root;
    for (const segment of segments) {
      if (typeof node !== 'object' || node === null || !Object.hasOwn(node, segment)) {
        return undefined;
      }
      node = this.isJsonArray(node) ? node[Number(segment)] : node[segment];
    }
    return node;
  }

  /**
   * Whether parsed data is plain JSON all the way down: what YAML parsed to plain data holds.
   *
   * @param value - the data.
   * @returns the narrowing.
   */
  isJsonValue(value: unknown): value is JsonValue {
    if (Array.isArray(value)) {
      return value.every((item: unknown) => this.isJsonValue(item));
    }
    if (typeof value === 'object' && value !== null) {
      return Object.values(value).every((child: unknown) => this.isJsonValue(child));
    }
    return (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    );
  }
}
