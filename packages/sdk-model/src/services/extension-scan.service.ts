import type { IJsonObject, JsonValue } from '@stainlex/config';
import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import type { ISpecDocument } from '@stainlex/openapi';

import { extensionCatalogue } from '../constants/extension-catalogue.constant.js';
import { nodeKindPlacements } from '../constants/node-kind-placements.constant.js';
import { specDataKeys, specNodeChildren } from '../constants/spec-node-children.constant.js';
import { ExtensionPlacement } from '../enums/extension-placement.enum.js';
import { HonouredExtensionScope } from '../enums/honoured-extension-scope.enum.js';
import { SpecNodeKind } from '../enums/spec-node-kind.enum.js';
import type { IExtensionDefinition } from '../interfaces/i-extension-definition.js';
import type { IExtensionFinding } from '../interfaces/i-extension-finding.js';
import type { IExtensionNode } from '../interfaces/i-extension-node.js';
import type { IExtensionScanContext } from '../interfaces/i-extension-scan-context.js';
import type { IExtensionScanParts } from '../interfaces/i-extension-scan-parts.js';
import type { IExtensionSite } from '../interfaces/i-extension-site.js';
import type { IExtensionWalk } from '../interfaces/i-extension-walk.js';
import type { IHonouredExtension } from '../interfaces/i-honoured-extension.js';
import { overrideSchemaName } from './extension-value.service.js';

/** Every Stainless extension starts with this; one that is not catalogued is probably a typo. */
const stainlessExtensionPrefix = 'x-stainless-';

/** A component schema's pointer: `/components/schemas/<name>`, and nothing beneath it. */
const componentSchemaPointerPattern = /^\/components\/schemas\/[^/]+$/;

/**
 * Reads every `x-stainless-*` extension of a spec and checks it against F8's catalogue: where it
 * sits, what shape its value has, and whether stainlex acts on it yet (P1).
 *
 * @remarks
 * The scan reads `bundledDocument`: the spec after `openapi.transforms` and before validation
 * drops keys, so an extension a transform adds is scanned and one it removes is not (F5, F8).
 *
 * Each object is classified from where it sits (`specNodeChildren`), never by resolving a `$ref`.
 * The one exception is a component schema that a request body's media type points at, which holds
 * the `requestBodySchema` placement too, because that is how specs usually share a request body.
 *
 * Findings, per catalogued key:
 * 1. an `x-stainless-*` key nothing catalogues: `Config/UndocumentedKey`;
 * 2. a placement the node does not hold: `OAS/ExtensionMisplaced`;
 * 3. a value of the wrong JSON kind (for an extension whose owner has no code for it):
 *    `OAS/ExtensionShapeInvalid`;
 * 4. an extension missing from the honoured list: `Config/NotYetHonoured`, tiered by F2: a Note
 *    when no generated target writes the node (nothing a configured method or declared model
 *    reaches, `$ref`s followed), otherwise the output-effect tier.
 *
 * Keys under `example`, `default` and the like, and the values of extensions, are data and are not
 * read, with one exception: an `x-stainless-override-schema` value is the schema generation reads
 * in place of its owner (F8), so it is scanned as that schema, and its scopes are judged as if it
 * stood where its owner does. While a valid override replaces a schema, every other extension
 * beside it, or anywhere beneath the schema it replaces, is `OAS/ExtensionMisplaced`, because
 * generation never reads it. An override that is not a schema object, and
 * `x-stainless-empty-object` on a schema typed as something other than an object (a 3.1 type list
 * naming `object` is an object), are `OAS/ExtensionShapeInvalid` and ignored. A component schema a
 * parameter's schema `$ref`s holds the pagination-property placement, as the parameter's own
 * schema does.
 */
export class ExtensionScanService {
  private readonly catalogueByName: ReadonlyMap<string, IExtensionDefinition> = new Map(
    extensionCatalogue.map((definition) => [definition.name, definition]),
  );

  private readonly catalogueNames: readonly string[] = extensionCatalogue.map(({ name }) => name);

  /**
   * @param parts - the services the scan runs.
   * @param honouredExtensions - the catalogued extensions stainlex acts on today, and where.
   */
  constructor(
    private readonly parts: IExtensionScanParts,
    private readonly honouredExtensions: readonly IHonouredExtension[],
  ) {}

  /**
   * Scans one spec and reports what is wrong with its extensions.
   *
   * @param spec - the loaded spec, whose bundled document is read.
   * @param context - the targets generated and the endpoints and models they write, which set
   *   `Config/NotYetHonoured`'s tier.
   * @param collector - receives the findings, each located at its key in the spec (or at the
   *   transform that wrote it).
   */
  scan(spec: ISpecDocument, context: IExtensionScanContext, collector: DiagnosticCollector): void {
    const walk: IExtensionWalk = {
      sites: [],
      requestBodyReferences: new Set(),
      parameterSchemaReferences: new Set(),
      overriddenPointers: new Set(),
    };
    this.collectSites(spec.bundledDocument, SpecNodeKind.root, [], walk);
    const writtenRoots = this.parts.specReachabilityService.listWrittenRoots(
      spec.bundledDocument,
      context,
    );
    for (const site of walk.sites) {
      const isWritten = this.parts.specReachabilityService.isWritten(
        writtenRoots,
        site.nodePointer,
      );
      const finding = this.judgeSite(site, walk, context, isWritten);
      if (finding !== null) {
        collector.add({
          ...finding,
          location: this.parts.specPointerService.locateNode(spec.positions, site.keyPointer),
          target: null,
        });
      }
    }
  }

  /**
   * Walks the document's objects depth first, recording each extension key it meets.
   *
   * @param value - the node being read.
   * @param kind - what the node is.
   * @param segments - the node's path from the root.
   * @param walk - collects the sites and the request-body references.
   */
  private collectSites(
    value: JsonValue,
    kind: SpecNodeKind,
    segments: readonly string[],
    walk: IExtensionWalk,
  ): void {
    if (this.isJsonArray(value)) {
      const itemKind = specNodeChildren[kind].other;
      if (itemKind !== null) {
        value.forEach((item, index) => {
          this.collectSites(item, itemKind, [...segments, String(index)], walk);
        });
      }
    } else if (typeof value === 'object' && value !== null) {
      this.collectEntries({ node: value, kind, segments }, walk);
    }
  }

  private isJsonArray(value: JsonValue): value is readonly JsonValue[] {
    return Array.isArray(value);
  }

  /**
   * Reads the keys of one object: an extension is recorded and not entered, anything else is
   * entered as the kind its parent says it is.
   */
  private collectEntries(owner: IExtensionNode, walk: IExtensionWalk): void {
    const { node, kind, segments } = owner;
    this.recordReferences(owner, walk);
    if (
      this.parts.extensionValueService.isSchemaKind(kind) &&
      this.parts.extensionValueService.isSchemaValue(node[overrideSchemaName])
    ) {
      walk.overriddenPointers.add(this.parts.specPointerService.format(segments));
    }
    for (const [key, child] of Object.entries(node)) {
      const isExtension = !specNodeChildren[kind].isNameMap && key.startsWith('x-');
      if (isExtension) {
        this.recordSite(key, owner, walk);
      }
      const childKind = isExtension
        ? this.resolveExtensionKind(kind, key)
        : this.resolveChildKind(kind, key);
      if (childKind !== null) {
        this.collectSites(child, childKind, [...segments, key], walk);
      }
    }
  }

  /** Records the `$ref` a request body's or a parameter's schema is written as. */
  private recordReferences(owner: IExtensionNode, walk: IExtensionWalk): void {
    const reference = owner.node.$ref;
    if (typeof reference !== 'string') {
      return;
    }
    if (owner.kind === SpecNodeKind.requestBodySchema) {
      walk.requestBodyReferences.add(reference);
    }
    if (owner.kind === SpecNodeKind.parameterSchema) {
      walk.parameterSchemaReferences.add(reference);
    }
  }

  /**
   * Decides whether an extension's value is entered: only an `x-stainless-override-schema` on a
   * schema is, as the schema it replaces, so it is read as its owner's kind. Every other extension
   * value is data.
   */
  private resolveExtensionKind(kind: SpecNodeKind, key: string): SpecNodeKind | null {
    return key === overrideSchemaName && this.parts.extensionValueService.isSchemaKind(kind)
      ? kind
      : null;
  }

  /**
   * Decides what a child of an object is.
   *
   * @returns its kind, or `null` for a value the scan never enters (data, or a key it does not read).
   */
  private resolveChildKind(kind: SpecNodeKind, key: string): SpecNodeKind | null {
    const children = specNodeChildren[kind];
    if (children.isNameMap) {
      return children.other;
    }
    return specDataKeys.includes(key) ? null : (children.named[key] ?? children.other);
  }

  /** Records a key stainlex catalogues or that looks like a Stainless extension. */
  private recordSite(name: string, owner: IExtensionNode, walk: IExtensionWalk): void {
    if (this.catalogueByName.has(name) || name.startsWith(stainlessExtensionPrefix)) {
      walk.sites.push({
        ...owner,
        name,
        nodePointer: this.parts.specPointerService.format(owner.segments),
        keyPointer: this.parts.specPointerService.format([...owner.segments, name]),
      });
    }
  }

  /**
   * Decides what, if anything, is wrong with one extension.
   *
   * @param isWritten - whether a generated target writes the node the extension sits on.
   * @returns the finding without its location, or `null` when the extension is placed, shaped and
   *   honoured correctly.
   */
  private judgeSite(
    site: IExtensionSite,
    walk: IExtensionWalk,
    context: IExtensionScanContext,
    isWritten: boolean,
  ): IExtensionFinding | null {
    const definition = this.catalogueByName.get(site.name);
    if (definition === undefined) {
      return this.buildUndocumentedFinding(site.name);
    }
    const placements = this.listNodePlacements(site, walk);
    if (this.parts.extensionValueService.isReplaced(site, walk.overriddenPointers)) {
      return {
        code: 'OAS/ExtensionMisplaced',
        severity: DiagnosticSeverity.warning,
        message: `${site.name} sits in a schema an x-stainless-override-schema replaces, so it is ignored; move it into the override.`,
        fix: null,
      };
    }
    if (!definition.placements.some((placement) => placements.includes(placement))) {
      return {
        code: 'OAS/ExtensionMisplaced',
        severity: DiagnosticSeverity.warning,
        message: `${site.name} is not valid on a ${site.kind} node; valid placements: ${definition.placements.join(', ')}.`,
        fix: null,
      };
    }
    const shapeProblem = this.parts.extensionValueService.findShapeProblem(site, definition);
    if (shapeProblem !== null) {
      return {
        code: 'OAS/ExtensionShapeInvalid',
        severity: DiagnosticSeverity.warning,
        message: `${site.name} must be ${shapeProblem}, so it is ignored.`,
        fix: null,
      };
    }
    return this.isHonoured(site, placements, context)
      ? null
      : this.buildNotYetHonouredFinding(definition, context, isWritten);
  }

  /** Whether an extension is honoured where it sits: listed, and inside its scope. */
  private isHonoured(
    site: IExtensionSite,
    placements: readonly ExtensionPlacement[],
    context: IExtensionScanContext,
  ): boolean {
    const honoured = this.honouredExtensions.find(({ name }) => name === site.name);
    return honoured !== undefined && this.isWithinScope(honoured.scope, site, placements, context);
  }

  /** Whether an extension sits where its honoured scope says it takes effect. */
  private isWithinScope(
    scope: HonouredExtensionScope,
    site: IExtensionSite,
    placements: readonly ExtensionPlacement[],
    context: IExtensionScanContext,
  ): boolean {
    const schemaPointer = this.parts.extensionValueService.toReplacedPointer(site.nodePointer);
    const isDeclaredModelSchema = context.writtenModelReferences.includes(`#${schemaPointer}`);
    switch (scope) {
      case HonouredExtensionScope.anywhere:
        return true;
      case HonouredExtensionScope.componentSchema:
        return componentSchemaPointerPattern.test(schemaPointer);
      case HonouredExtensionScope.declaredModelSchema:
        return isDeclaredModelSchema;
      case HonouredExtensionScope.paramsTypeName:
        return this.isParamsTypeName(site, placements);
      case HonouredExtensionScope.requestMediaType:
        return site.kind === SpecNodeKind.requestBodyMediaType;
      case HonouredExtensionScope.declaredModelSchemaOrOperation:
        return isDeclaredModelSchema || placements.includes(ExtensionPlacement.operation);
    }
  }

  /** Whether an extension is a string on a request body's schema: a params type name. */
  private isParamsTypeName(
    site: IExtensionSite,
    placements: readonly ExtensionPlacement[],
  ): boolean {
    return (
      placements.includes(ExtensionPlacement.requestBodySchema) &&
      typeof site.node[site.name] === 'string'
    );
  }

  private buildUndocumentedFinding(name: string): IExtensionFinding {
    const suggestion = this.parts.keyOwnershipRegistryService.findNearestName(
      name,
      this.catalogueNames,
    );
    return {
      code: 'Config/UndocumentedKey',
      severity: DiagnosticSeverity.warning,
      message: `${name} is not a documented Stainless extension.`,
      fix: suggestion === null ? null : `Did you mean ${suggestion}?`,
    };
  }

  private buildNotYetHonouredFinding(
    definition: IExtensionDefinition,
    context: IExtensionScanContext,
    isWritten: boolean,
  ): IExtensionFinding {
    const outcome = isWritten
      ? this.parts.unhonouredKeyReportService.resolveExtensionTier(
          definition.owner,
          context.enabledTargets,
          context.generatedTargets,
        )
      : {
          severity: DiagnosticSeverity.note,
          reason: 'no generated target writes the node it sits on',
        };
    return {
      code: 'Config/NotYetHonoured',
      severity: outcome.severity,
      message: `${definition.name} is not honoured yet (${definition.owner}); ${outcome.reason}.`,
      fix: null,
    };
  }

  /**
   * Lists every placement an object holds: the ones its position gives it, plus the ones its own
   * content adds.
   */
  private listNodePlacements(
    site: IExtensionSite,
    walk: IExtensionWalk,
  ): readonly ExtensionPlacement[] {
    const placements = [...(nodeKindPlacements[site.kind] ?? [])];
    const reference = `#${this.parts.extensionValueService.toReplacedPointer(site.nodePointer)}`;
    if (site.kind === SpecNodeKind.schema && walk.requestBodyReferences.has(reference)) {
      placements.push(ExtensionPlacement.requestBodySchema);
    }
    if (site.kind === SpecNodeKind.schema && walk.parameterSchemaReferences.has(reference)) {
      placements.push(ExtensionPlacement.paginationProperty);
    }
    return [...placements, ...this.listContentPlacements(site.node, placements)];
  }

  /**
   * Lists what an object's own `enum`, `const` and `type` add to the placements its position gave it.
   *
   * @remarks
   * A `const` is a one-value enum: the reference Anthropic spec puts `x-stainless-nominal` on
   * `{const, description}` union variants (UNCONFIRMED, D38).
   */
  private listContentPlacements(
    node: IJsonObject,
    placements: readonly ExtensionPlacement[],
  ): readonly ExtensionPlacement[] {
    const contentPlacements: ExtensionPlacement[] = [];
    const enumValues = this.listEnumValues(node);
    if (placements.includes(ExtensionPlacement.schema) && enumValues !== null) {
      contentPlacements.push(ExtensionPlacement.enumSchema);
      if (enumValues.length === 1) {
        contentPlacements.push(ExtensionPlacement.singleValueEnum);
      }
    }
    if (placements.includes(ExtensionPlacement.property) && this.isArrayType(node.type)) {
      contentPlacements.push(ExtensionPlacement.arrayProperty);
    }
    return contentPlacements;
  }

  /** Reads a schema's `enum`, or its `const` as the one-value enum it is; `null` for neither. */
  private listEnumValues(node: IJsonObject): readonly JsonValue[] | null {
    if (Object.hasOwn(node, 'const')) {
      return [node.const ?? null];
    }
    const enumValues = node.enum;
    return enumValues !== undefined && this.isJsonArray(enumValues) ? enumValues : null;
  }

  private isArrayType(type: JsonValue | undefined): boolean {
    return type === 'array' || (Array.isArray(type) && type.includes('array'));
  }
}
