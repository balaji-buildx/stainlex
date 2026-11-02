import type { IJsonObject, JsonValue } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';

import { mappingReference } from '../constants/component-section.constant.js';
import type { IBundleContext } from '../interfaces/i-bundle-context.js';
import type { IBundleRun } from '../interfaces/i-bundle-run.js';
import type { IBundledSpec } from '../interfaces/i-bundled-spec.js';
import type { IParsedSpec } from '../interfaces/i-parsed-spec.js';
import type { IPointerOrigin } from '../interfaces/i-pointer-origin.js';
import type { IReferenceTarget } from '../interfaces/i-reference-target.js';
import type { ISpecLoadScope } from '../interfaces/i-spec-load-scope.js';
import type { ISpecSourceFile } from '../interfaces/i-spec-source-file.js';
import type { ComponentPlacementService } from './component-placement.service.js';
import type { ReferenceBoundaryService } from './reference-boundary.service.js';
import type { ReferenceTargetService } from './reference-target.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/**
 * Bundles a root spec and every file its relative `$ref`s reach into one document, remembering
 * where each node came from (F1).
 *
 * @remarks
 * - A relative reference at a schema, parameter, response, request-body, header or example
 *   position becomes an internal `$ref` to `#/components/<section>/<name>` (see
 *   {@link ComponentPlacementService}). A reference anywhere else, such as a path item or the
 *   entry of a `components` section itself, is inlined in place, with any keys written beside the
 *   `$ref` laid over the content.
 * - A `#` reference inside a referenced file points into that file, as JSON Reference says. The
 *   root's own `#` references are left as written.
 * - A remote `http(s)` document is fetched over HTTPS only, once per load, and only under
 *   `--allow-remote-refs`; otherwise, or when it cannot be fetched or parsed, its reference is
 *   `Schema/ExternalReference` at the `$ref` and is left as the absolute URL (D35, P8). It is
 *   bundled like a local file, its locations naming its URL.
 * - References are followed depth first, one at a time, so load order never depends on which
 *   fetch finishes first. A target is named before its content is copied, so a
 *   cycle across files ends at the name, and each file is read once whatever it is called. A
 *   target reached again while it is still being inlined becomes an internal `$ref` to where it
 *   is being inlined.
 * - A `discriminator.mapping` value that names a file or a fragment (`./pet.yaml#/Dog`,
 *   `cat.yaml`) is rewritten like a `$ref` to the same schema; a bare schema name is kept.
 * - Objects are walked in their source key order, so files load in the order the spec writes
 *   their references (P3, D24).
 * - A local reference is followed only inside the repository that holds the root spec, else
 *   inside the root spec's directory; any other is `Schema/ExternalReference` at the `$ref` and is
 *   never read (D51).
 * - A reference to a missing file or node is `OAS/ReferenceNotFound` at that `$ref`, in the file
 *   that holds it. It is left pointing at the file it named, relative to the root, so it is never
 *   mistaken for one of the root's own references.
 */
export class SpecBundlerService {
  /**
   * @param referenceTargetService - reads each referenced file and finds the node a reference
   *   reaches.
   * @param componentPlacementService - places a reference's target under `components` and
   *   merges the placed components into the root.
   * @param specPointerService - writes JSON pointers.
   * @param referenceBoundaryService - finds the directory each root's local references are
   *   confined to (D51).
   */
  constructor(
    private readonly referenceTargetService: ReferenceTargetService,
    private readonly componentPlacementService: ComponentPlacementService,
    private readonly specPointerService: SpecPointerService,
    private readonly referenceBoundaryService: ReferenceBoundaryService,
  ) {}

  /**
   * Bundles one root spec.
   *
   * @param root - the root file as read.
   * @param parsed - the root parsed, already known to be a mapping with a supported version.
   * @param collector - receives every finding.
   * @param loadScope - whether remote documents may be fetched, and the load's fetches so far,
   *   shared with the load's other roots.
   * @returns the bundled document, the origin of each of its subtrees, every file read in load
   *   order (the root, then first-reference order, depth first) and each file's position index.
   * @throws PipelineStoppedException when a local referenced file is not well-formed YAML or
   *   JSON. A remote one is a finding instead.
   */
  async bundle(
    root: ISpecSourceFile,
    parsed: IParsedSpec,
    collector: DiagnosticCollector,
    loadScope: ISpecLoadScope,
  ): Promise<IBundledSpec> {
    const rootFile = this.referenceTargetService.toLoadedFile(root.path, parsed);
    const run: IBundleRun = {
      collector,
      rootFile,
      referenceBoundary: this.referenceBoundaryService.findBoundary(root.path),
      loadScope,
      filesByKey: new Map([[rootFile.key, rootFile]]),
      sourceFiles: [root],
      positionsByFile: new Map([[rootFile.file, parsed.positions]]),
      assignedReferences: new Map(),
      expandingReferences: new Map(),
      placedComponents: new Map(),
    };
    const origins: IPointerOrigin[] = [
      { pointerPrefix: '', file: rootFile.file, sourcePointer: '' },
    ];
    const context = { file: rootFile, sourceSegments: [], outputSegments: [], origins };
    const data = await this.rewriteNode(rootFile.data, context, run);
    return {
      data: this.componentPlacementService.mergeIntoRoot(data, origins, run),
      origins,
      sourceFiles: run.sourceFiles,
      positionsByFile: run.positionsByFile,
    };
  }

  /**
   * Takes a root as one document without following its references: a Swagger 2 spec, which is
   * upgraded as it stands and then bundled like any other root.
   *
   * @param root - the root file as read.
   * @param parsed - the root parsed, already known to be a mapping.
   * @returns the root's data, one origin for the whole of it, and its own position index.
   * @throws Error when the parsed root is not a mapping, which would be a parser fault.
   */
  adoptWithoutBundling(root: ISpecSourceFile, parsed: IParsedSpec): IBundledSpec {
    const rootFile = this.referenceTargetService.toLoadedFile(root.path, parsed);
    if (!this.componentPlacementService.isJsonObject(rootFile.data)) {
      throw new Error(`the parsed spec file ${rootFile.file} is not a mapping`);
    }
    return {
      data: rootFile.data,
      origins: [{ pointerPrefix: '', file: rootFile.file, sourcePointer: '' }],
      sourceFiles: [root],
      positionsByFile: new Map([[rootFile.file, parsed.positions]]),
    };
  }

  /**
   * Copies a node into the bundle, rewriting every relative reference in it.
   */
  private async rewriteNode(
    node: JsonValue,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<JsonValue> {
    if (typeof node !== 'object' || node === null) {
      return this.rewriteScalar(node, context, run);
    }
    if (this.referenceTargetService.isJsonArray(node)) {
      const items: JsonValue[] = [];
      for (const [index, item] of node.entries()) {
        items.push(await this.rewriteNode(item, this.descend(context, String(index)), run));
      }
      return items;
    }
    const reference = node.$ref;
    if (typeof reference === 'string' && this.isBundled(reference, context, run)) {
      return this.rewriteReference(node, reference, context, run);
    }
    return this.withReference(node, null, context, run);
  }

  /**
   * Copies a scalar, rewriting a `discriminator.mapping` value that names another file the way a
   * `$ref` to the same schema is rewritten, so the mapping and the `oneOf` agree.
   */
  private async rewriteScalar(
    node: string | number | boolean | null,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<JsonValue> {
    if (typeof node !== 'string' || !this.isMappingReference(node, context, run)) {
      return node;
    }
    const target = await this.referenceTargetService.resolveTarget(node, context, run);
    return target === null
      ? this.referenceTargetService.toUnresolvedReference(node, context, run)
      : this.toPlacedReference(target, 'schemas', context, run);
  }

  /**
   * Replaces a relative reference by an internal one or by the content it reaches.
   */
  private async rewriteReference(
    node: IJsonObject,
    reference: string,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<JsonValue> {
    const target = await this.referenceTargetService.resolveTarget(reference, context, run);
    if (target === null) {
      const unresolved = this.referenceTargetService.toUnresolvedReference(reference, context, run);
      return this.withReference(node, unresolved, context, run);
    }
    const section = this.componentPlacementService.toComponentSection(context.outputSegments);
    if (!this.isInlined(target, section, context, run)) {
      const placed = await this.toPlacedReference(target, section ?? 'schemas', context, run);
      return this.withReference(node, placed, context, run);
    }
    if (section !== null) {
      const entryReference = `#${this.specPointerService.format(context.outputSegments)}`;
      run.assignedReferences.set(
        target.key,
        run.assignedReferences.get(target.key) ?? entryReference,
      );
    }
    return this.inlineTarget(node, target, context, run);
  }

  /**
   * Whether a found target is copied in place: it is in another file, and the reference sits
   * where nothing is placed under `components`, or on an entry of a `components` section itself.
   */
  private isInlined(
    target: IReferenceTarget,
    section: string | null,
    context: IBundleContext,
    run: IBundleRun,
  ): boolean {
    if (target.file === run.rootFile) {
      return false;
    }
    return (
      section === null || this.componentPlacementService.isSectionEntry(context.outputSegments)
    );
  }

  /**
   * The reference that replaces one whose found target is not inlined: a plain internal pointer
   * into the root, or the placed component.
   */
  private async toPlacedReference(
    target: IReferenceTarget,
    section: string,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<string> {
    if (target.file === run.rootFile) {
      return `#${this.specPointerService.format(target.segments)}`;
    }
    return this.placeComponent(target, section, context, run);
  }

  /**
   * Copies an object in its source key order, rewriting each value, with `$ref` set to
   * `reference` unless it is `null`.
   *
   * @remarks
   * Source order, not `Object.keys` order, so a `default` response written before `200` has its
   * references followed first: load order, and so the spec hash, follows the file (P3).
   */
  private async withReference(
    node: IJsonObject,
    reference: string | null,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<IJsonObject> {
    const entries: Array<[string, JsonValue]> = [];
    for (const key of this.listSourceKeys(node, context)) {
      const value =
        key === '$ref' && reference !== null
          ? reference
          : await this.rewriteNode(node[key] ?? null, this.descend(context, key), run);
      entries.push([key, value]);
    }
    return Object.fromEntries(entries);
  }

  /**
   * An object's keys in the order its file writes them, or its own key order when the file's
   * order does not describe exactly these keys (an object built by a YAML merge key).
   */
  private listSourceKeys(node: IJsonObject, context: IBundleContext): readonly string[] {
    const keys = Object.keys(node);
    const sourceKeys = context.file.keyOrder.get(
      this.specPointerService.format(context.sourceSegments),
    );
    const isExact =
      sourceKeys?.length === keys.length && sourceKeys.every((key) => Object.hasOwn(node, key));
    return isExact ? sourceKeys : keys;
  }

  /**
   * Puts a reference's content where the reference was, recording where it came from.
   */
  private async inlineTarget(
    node: IJsonObject,
    target: IReferenceTarget,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<JsonValue> {
    const expandingPointer = run.expandingReferences.get(target.key);
    if (expandingPointer !== undefined) {
      return this.withReference(node, `#${expandingPointer}`, context, run);
    }
    const pointerPrefix = this.specPointerService.format(context.outputSegments);
    run.expandingReferences.set(target.key, pointerPrefix);
    context.origins.push({
      pointerPrefix,
      file: target.file.file,
      sourcePointer: this.specPointerService.format(target.segments),
    });
    const targetContext = { ...context, file: target.file, sourceSegments: target.segments };
    const content = await this.rewriteNode(target.node, targetContext, run);
    run.expandingReferences.delete(target.key);
    const siblings = Object.entries(await this.withReference(node, null, context, run)).filter(
      ([key]) => key !== '$ref',
    );
    return this.componentPlacementService.isJsonObject(content)
      ? { ...content, ...Object.fromEntries(siblings) }
      : content;
  }

  /**
   * Places a target under `#/components/<section>/<name>`, copying it the first time it is
   * reached, and returns the internal `$ref` to it.
   */
  private async placeComponent(
    target: IReferenceTarget,
    section: string,
    context: IBundleContext,
    run: IBundleRun,
  ): Promise<string> {
    const assigned = run.assignedReferences.get(target.key);
    if (assigned !== undefined) {
      return assigned;
    }
    const referenceLocation = this.referenceTargetService.locateReference(context);
    const component = this.componentPlacementService.reserve(
      target,
      section,
      referenceLocation,
      run,
    );
    component.content = await this.rewriteNode(
      target.node,
      {
        file: target.file,
        sourceSegments: target.segments,
        outputSegments: ['components', section, component.name],
        origins: component.origins,
      },
      run,
    );
    this.componentPlacementService.settle(component, run);
    return `#${component.pointer}`;
  }

  /**
   * Whether a reference is followed: any but one of the root's own `#` ones.
   */
  private isBundled(reference: string, context: IBundleContext, run: IBundleRun): boolean {
    return !(reference.startsWith('#') && context.file === run.rootFile);
  }

  private descend(context: IBundleContext, segment: string): IBundleContext {
    return {
      ...context,
      sourceSegments: [...context.sourceSegments, segment],
      outputSegments: [...context.outputSegments, segment],
    };
  }

  /**
   * Whether a string sits at `discriminator.mapping.<value>` and names another file or a fragment
   * to follow, rather than a bare schema name such as `Dog`.
   */
  private isMappingReference(value: string, context: IBundleContext, run: IBundleRun): boolean {
    const [discriminatorKey, mappingKey] = context.outputSegments.slice(-3, -1);
    const isMappingValue = discriminatorKey === 'discriminator' && mappingKey === 'mapping';
    return isMappingValue && mappingReference.test(value) && this.isBundled(value, context, run);
  }
}
