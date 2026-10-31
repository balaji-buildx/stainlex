import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';

import type { JsonValue } from '@stainlex/config';
import type { ISpecLocation } from '@stainlex/diagnostics';

import type { IBundleContext } from '../interfaces/i-bundle-context.js';
import type { IBundleRun } from '../interfaces/i-bundle-run.js';
import type { ILoadedSpecFile } from '../interfaces/i-loaded-spec-file.js';
import type { IParsedSpec } from '../interfaces/i-parsed-spec.js';
import type { IReferenceTarget } from '../interfaces/i-reference-target.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecParserService } from './spec-parser.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/**
 * Finds the node a relative `$ref` reaches while a spec is bundled, reading each file it names
 * once.
 *
 * @remarks
 * A file is known by its real path, lower-cased on Windows, so `./a.yaml`, `a.yaml` and
 * `schemas/../a.yaml` are one file (F1). It is read from disk only: remote references never reach
 * here (P8).
 */
export class ReferenceTargetService {
  /**
   * @param specParserService - parses each referenced file and indexes its positions.
   * @param specPointerService - writes and parses JSON pointers and locates nodes.
   * @param specDiagnosticService - records the findings.
   */
  constructor(
    private readonly specParserService: SpecParserService,
    private readonly specPointerService: SpecPointerService,
    private readonly specDiagnosticService: SpecDiagnosticService,
  ) {}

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
   * Finds the node a reference reaches, reading its file on first use.
   *
   * @param reference - the `$ref` value: a relative file, a `#` fragment, or both.
   * @param context - where the `$ref` sits. A file in it resolves against the referring file's
   *   directory, and a bare `#` fragment points into the referring file.
   * @param run - the bundle's state, which keeps every file read.
   * @returns the target, or `null` when its file or node does not exist. That is an
   *   `OAS/ReferenceNotFound` at the `$ref`, in the referring file.
   * @throws PipelineStoppedException when the referenced file is not well-formed YAML or JSON.
   */
  resolveTarget(
    reference: string,
    context: IBundleContext,
    run: IBundleRun,
  ): IReferenceTarget | null {
    const [filePart, fragment] = this.splitReference(reference);
    const file =
      filePart === ''
        ? context.file
        : this.loadReferencedFile(resolve(dirname(context.file.path), filePart), run);
    if (file === null) {
      return this.reportNotFound(
        context,
        run,
        `The reference '${reference}' points at a file that does not exist or cannot be read.`,
      );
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
    return { file, segments, node, key: `${file.key}#${this.specPointerService.format(segments)}` };
  }

  /**
   * Writes the reference a target that could not be found is left with: the file it named,
   * relative to the root's directory, so it can never be read as one of the root's own `#`
   * references.
   *
   * @param reference - the `$ref` value as written.
   * @param context - where the `$ref` sits. A bare `#` fragment names the referring file itself.
   * @param run - the bundle's state.
   * @returns the `/`-separated reference.
   */
  toUnresolvedReference(reference: string, context: IBundleContext, run: IBundleRun): string {
    const [filePart, fragment] = this.splitReference(reference);
    const targetPath =
      filePart === '' ? context.file.path : resolve(dirname(context.file.path), filePart);
    const file = relative(dirname(run.rootFile.path), targetPath).split(sep).join('/');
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
    return this.specPointerService.locateNearest(
      context.file.positions,
      this.specPointerService.format([...context.sourceSegments, '$ref']),
    );
  }

  private reportNotFound(context: IBundleContext, run: IBundleRun, message: string): null {
    this.specDiagnosticService.reportReferenceNotFound(
      run.collector,
      this.locateReference(context),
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
   * Reads and parses a referenced file, or returns the copy read before under another spelling.
   */
  private loadReferencedFile(path: string, run: IBundleRun): ILoadedSpecFile | null {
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
    const file = path.split(sep).join('/');
    const loadedFile = this.toLoadedFile(
      path,
      this.specParserService.parse(file, rawBytes, run.collector),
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
   * @param path - a file that exists.
   * @returns its real path, lower-cased on Windows.
   */
  toFileKey(path: string): string {
    const realPath = realpathSync.native(path);
    return process.platform === 'win32' ? realPath.toLowerCase() : realPath;
  }

  /**
   * Percent-decodes a URI fragment and splits it as a JSON pointer.
   */
  private parseFragment(fragment: string): readonly string[] | null {
    try {
      return this.specPointerService.parse(decodeURIComponent(fragment));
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
