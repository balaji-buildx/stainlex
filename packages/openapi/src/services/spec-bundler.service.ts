import type { IJsonObject, JsonValue } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';

import { remoteReference } from '../constants/spec-version.constant.js';
import type { IBundleContext } from '../interfaces/i-bundle-context.js';
import type { IBundleRun } from '../interfaces/i-bundle-run.js';
import type { IBundledSpec } from '../interfaces/i-bundled-spec.js';
import type { IParsedSpec } from '../interfaces/i-parsed-spec.js';
import type { IPointerOrigin } from '../interfaces/i-pointer-origin.js';
import type { IReferenceTarget } from '../interfaces/i-reference-target.js';
import type { ISpecSourceFile } from '../interfaces/i-spec-source-file.js';
import type { ComponentPlacementService } from './component-placement.service.js';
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
 *   root's own `#` references and remote `http(s)` references are left as written; nothing is
 *   ever fetched (P8).
 * - References are followed depth first. A target is named before its content is copied, so a
 *   cycle across files ends at the name, and each file is read once whatever it is called. A
 *   target reached again while it is still being inlined becomes an internal `$ref` to where it
 *   is being inlined.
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
   */
  constructor(
    private readonly referenceTargetService: ReferenceTargetService,
    private readonly componentPlacementService: ComponentPlacementService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Bundles one root spec.
   *
   * @param root - the root file as read.
   * @param parsed - the root parsed, already known to be a mapping with a supported version.
   * @param collector - receives every finding.
   * @returns the bundled document, the origin of each of its subtrees, every file read in load
   *   order (the root, then first-reference order, depth first) and each file's position index.
   * @throws PipelineStoppedException when a referenced file is not well-formed YAML or JSON.
   */
  bundle(root: ISpecSourceFile, parsed: IParsedSpec, collector: DiagnosticCollector): IBundledSpec {
    const rootFile = this.referenceTargetService.toLoadedFile(root.path, parsed);
    const run: IBundleRun = {
      collector,
      rootFile,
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
    const data = this.rewriteNode(parsed.data, context, run);
    return {
      data: this.componentPlacementService.mergeIntoRoot(data, origins, run),
      origins,
      sourceFiles: run.sourceFiles,
      positionsByFile: run.positionsByFile,
    };
  }

  /**
   * Copies a node into the bundle, rewriting every relative reference in it.
   */
  private rewriteNode(node: unknown, context: IBundleContext, run: IBundleRun): JsonValue {
    if (Array.isArray(node)) {
      return node.map((item: unknown, index) =>
        this.rewriteNode(item, this.descend(context, String(index)), run),
      );
    }
    if (typeof node !== 'object' || node === null) {
      return this.requireJsonPrimitive(node);
    }
    if (
      '$ref' in node &&
      typeof node.$ref === 'string' &&
      this.isBundled(node.$ref, context, run)
    ) {
      return this.rewriteReference(node, node.$ref, context, run);
    }
    return this.withReference(node, null, context, run);
  }

  /**
   * Replaces a relative reference by an internal one or by the content it reaches.
   */
  private rewriteReference(
    node: object,
    reference: string,
    context: IBundleContext,
    run: IBundleRun,
  ): JsonValue {
    const target = this.referenceTargetService.resolveTarget(reference, context, run);
    if (target === null) {
      const unresolved = this.referenceTargetService.toUnresolvedReference(reference, context, run);
      return this.withReference(node, unresolved, context, run);
    }
    if (target.file === run.rootFile) {
      const rootReference = `#${this.specPointerService.format(target.segments)}`;
      return this.withReference(node, rootReference, context, run);
    }
    const section = this.componentPlacementService.toComponentSection(context.outputSegments);
    if (section === null) {
      return this.inlineTarget(node, target, context, run);
    }
    if (this.componentPlacementService.isSectionEntry(context.outputSegments)) {
      const entryReference = `#${this.specPointerService.format(context.outputSegments)}`;
      run.assignedReferences.set(
        target.key,
        run.assignedReferences.get(target.key) ?? entryReference,
      );
      return this.inlineTarget(node, target, context, run);
    }
    return this.withReference(
      node,
      this.placeComponent(target, section, context, run),
      context,
      run,
    );
  }

  /**
   * Copies an object, rewriting each value, with `$ref` set to `reference` unless it is `null`.
   */
  private withReference(
    node: object,
    reference: string | null,
    context: IBundleContext,
    run: IBundleRun,
  ): IJsonObject {
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => [
        key,
        key === '$ref' && reference !== null
          ? reference
          : this.rewriteNode(value, this.descend(context, key), run),
      ]),
    );
  }

  /**
   * Puts a reference's content where the reference was, recording where it came from.
   */
  private inlineTarget(
    node: object,
    target: IReferenceTarget,
    context: IBundleContext,
    run: IBundleRun,
  ): JsonValue {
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
    const content = this.rewriteNode(target.node, targetContext, run);
    run.expandingReferences.delete(target.key);
    const siblings = Object.entries(this.withReference(node, null, context, run)).filter(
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
  private placeComponent(
    target: IReferenceTarget,
    section: string,
    context: IBundleContext,
    run: IBundleRun,
  ): string {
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
    component.content = this.rewriteNode(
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
   * Whether a reference is followed: not a remote one, and not one of the root's own `#` ones.
   */
  private isBundled(reference: string, context: IBundleContext, run: IBundleRun): boolean {
    const isRootFragment = reference.startsWith('#') && context.file === run.rootFile;
    return !isRootFragment && !remoteReference.test(reference);
  }

  private descend(context: IBundleContext, segment: string): IBundleContext {
    return {
      ...context,
      sourceSegments: [...context.sourceSegments, segment],
      outputSegments: [...context.outputSegments, segment],
    };
  }

  /**
   * Narrows a parsed scalar. YAML parsed to plain data holds no other kind of value.
   *
   * @throws Error for any other value, which would be a parser fault.
   */
  private requireJsonPrimitive(node: unknown): JsonValue {
    if (
      node === null ||
      typeof node === 'string' ||
      typeof node === 'number' ||
      typeof node === 'boolean'
    ) {
      return node;
    }
    throw new Error(`a parsed spec held a ${typeof node}, which JSON cannot`);
  }
}
