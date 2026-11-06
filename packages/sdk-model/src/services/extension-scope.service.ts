import { isJsonArray, type JsonValue } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import {
  nodeTargetSynonyms,
  typescriptTarget,
} from '../constants/node-target-synonyms.constant.js';
import {
  onlyExtensionName,
  skipExtensionName,
} from '../constants/target-inclusion-extensions.constant.js';
import { ExtensionPlacement } from '../enums/extension-placement.enum.js';
import { HonouredExtensionScope } from '../enums/honoured-extension-scope.enum.js';
import { SpecNodeKind } from '../enums/spec-node-kind.enum.js';
import type { IExtensionScanContext } from '../interfaces/i-extension-scan-context.js';
import type { IExtensionSite } from '../interfaces/i-extension-site.js';
import type { IExtensionWalk } from '../interfaces/i-extension-walk.js';
import type { ExtensionValueService } from './extension-value.service.js';

/** A component schema's pointer: `/components/schemas/<name>`, and nothing beneath it. */
const componentSchemaPointerPattern = /^\/components\/schemas\/[^/]+$/;

/** The nodes, beside a declared model's schema, that `x-stainless-skip` and its siblings exclude (D47). */
const targetInclusionSiteKinds: readonly SpecNodeKind[] = [
  SpecNodeKind.property,
  SpecNodeKind.unionVariant,
];

/**
 * The nodes, beside a declared model's schema, whose deprecation the SDK model reads (F6, F8): a
 * parameter's own schema too, unless it is a path parameter's (M2a task 9, pending row 25).
 */
const deprecationSiteKinds: readonly SpecNodeKind[] = [
  SpecNodeKind.operation,
  SpecNodeKind.property,
  SpecNodeKind.unionVariant,
  SpecNodeKind.parameterSchema,
];

/**
 * The uses through which a component schema's skip and deprecation reach the SDK model (M2a task 9,
 * F-3): a property, a union variant or a parameter's own schema that `$ref`s it, directly or as its
 * lone `allOf` entry. The walk records a path parameter's schema, and a union entry the model
 * collapses to, as `schema`, so neither counts (fix round 1).
 */
const componentUseKinds: readonly SpecNodeKind[] = [
  ...targetInclusionSiteKinds,
  SpecNodeKind.parameterSchema,
];

/**
 * Decides whether an honoured extension sits where its scope says it takes effect (F8), so the
 * extension scan reports it only when it is somewhere the SDK model ignores.
 *
 * @remarks
 * Each `HonouredExtensionScope` is one check over the extension's site, the walk's recorded
 * references and the declared models.
 */
export class ExtensionScopeService {
  /**
   * @param specPointerService - parses and writes the pointers a site and a response are keyed by.
   * @param extensionValueService - says which placements a site holds and what an override replaces.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly extensionValueService: ExtensionValueService,
  ) {}

  /**
   * Whether an extension sits where its honoured scope says it takes effect.
   *
   * @param scope - where the extension takes effect.
   * @param site - the extension and the node carrying it.
   * @param walk - what the scan's walk recorded: request-body references and success responses.
   * @param context - the declared models, which some scopes are judged against.
   * @returns whether the SDK model reads the extension at this site.
   */
  isWithinScope(
    scope: HonouredExtensionScope,
    site: IExtensionSite,
    walk: IExtensionWalk,
    context: IExtensionScanContext,
  ): boolean {
    const readSite: IExtensionSite = walk.parameterContentSchemaPointers.has(site.nodePointer)
      ? { ...site, kind: SpecNodeKind.parameterSchema }
      : site;
    const schemaPointer = this.extensionValueService.toReplacedPointer(site.nodePointer);
    const isDeclaredModelSchema = context.writtenModelReferences.includes(`#${schemaPointer}`);
    const checkByScope: Readonly<Record<HonouredExtensionScope, () => boolean>> = {
      [HonouredExtensionScope.anywhere]: () => true,
      [HonouredExtensionScope.componentSchema]: () =>
        componentSchemaPointerPattern.test(schemaPointer),
      [HonouredExtensionScope.declaredModelSchema]: () => isDeclaredModelSchema,
      [HonouredExtensionScope.deprecationPlacement]: () =>
        this.isDeprecationSite(readSite, isDeclaredModelSchema, walk) ||
        this.isComponentUse(schemaPointer, walk),
      [HonouredExtensionScope.targetInclusionPlacement]: () =>
        isDeclaredModelSchema ||
        (targetInclusionSiteKinds.includes(site.kind) && !this.isUnreadSite(site, walk)) ||
        this.isReferencedInclusionSite(readSite, schemaPointer, walk, context),
      [HonouredExtensionScope.paramName]: () => this.isParamName(site, walk),
      [HonouredExtensionScope.bodyMediaType]: () =>
        site.kind === SpecNodeKind.requestBodyMediaType || this.isSuccessMediaType(site, walk),
      [HonouredExtensionScope.undeclaredSchema]: () => !isDeclaredModelSchema,
    };
    return checkByScope[scope]();
  }

  /**
   * Whether a node reads a deprecation: a declared model's schema, an operation, a property, a
   * variant the union keeps, or a parameter's own schema other than a path parameter's, whose
   * positional argument TypeScript does not tag (UNCONFIRMED: no source shows one).
   */
  private isDeprecationSite(
    site: IExtensionSite,
    isDeclaredModelSchema: boolean,
    walk: IExtensionWalk,
  ): boolean {
    return (
      isDeclaredModelSchema ||
      (deprecationSiteKinds.includes(site.kind) && !this.isUnreadSite(site, walk))
    );
  }

  /**
   * Whether the SDK model reads no skip or deprecation on a node its kind would otherwise carry them
   * on: a path parameter's own schema, or a union entry the union collapses to or never reads, whose
   * variant is never built (fix round 2: `UnionModelService.buildUnion` types the entry alone).
   */
  private isUnreadSite(site: IExtensionSite, walk: IExtensionWalk): boolean {
    return (
      walk.pathParameterSchemaPointers.has(site.nodePointer) ||
      walk.collapsedVariantPointers.has(site.nodePointer)
    );
  }

  /**
   * Whether a target-inclusion extension sits where M2a task 9 reads it (F-3 to F-5): on a request
   * body's own schema; on a parameter's own schema (its first `content` schema included), unless a
   * path parameter would be left out of typescript; as `x-stainless-skip: true` on an `allOf` entry
   * of a schema that is no declared model; or on a component schema every use of which is a
   * property, a union variant the union keeps or a parameter schema that is not a path
   * parameter's.
   */
  private isReferencedInclusionSite(
    site: IExtensionSite,
    schemaPointer: string,
    walk: IExtensionWalk,
    context: IExtensionScanContext,
  ): boolean {
    if (site.kind === SpecNodeKind.requestBodySchema) {
      return true;
    }
    if (site.kind === SpecNodeKind.parameterSchema) {
      return (
        !walk.pathParameterSchemaPointers.has(site.nodePointer) ||
        this.isTypescriptKept(site.name, site.node[site.name])
      );
    }
    const segments = this.specPointerService.parse(schemaPointer) ?? [];
    return segments.at(-2) === 'allOf'
      ? this.isSkippedComposition(
          site,
          this.specPointerService.format(segments.slice(0, -2)),
          walk,
          context,
        )
      : this.isComponentUse(schemaPointer, walk);
  }

  /**
   * Whether an `allOf` entry's extension is `x-stainless-skip: true` and the schema it skips is one
   * the SDK model leaves out (ruling 9-a): a property, a kept union variant or a parameter schema
   * that is not a path parameter's, written inline; or a component used only by them. A declared
   * model's composition is not: its model is built from the merged entries, which no skip reaches.
   * The list form is not read.
   */
  private isSkippedComposition(
    site: IExtensionSite,
    compositionPointer: string,
    walk: IExtensionWalk,
    context: IExtensionScanContext,
  ): boolean {
    const isSkipTrue = site.name === skipExtensionName && site.node[site.name] === true;
    const kind = walk.allOfOwnerKinds.get(compositionPointer);
    const isUsed =
      (kind !== undefined && componentUseKinds.includes(kind)) ||
      this.isComponentUse(compositionPointer, walk);
    return (
      isSkipTrue && isUsed && !context.writtenModelReferences.includes(`#${compositionPointer}`)
    );
  }

  /**
   * Whether a schema is a component every use of which is a property, a union variant the union
   * keeps or a parameter schema that is not a path parameter's (F-3), so the SDK model reads its
   * extension at each use. A component used nowhere, or anywhere else (a response root, an array
   * item, a request body, a path parameter, a union entry the union collapses to), is not (Review
   * Focus 3).
   */
  private isComponentUse(schemaPointer: string, walk: IExtensionWalk): boolean {
    const kinds = walk.useReferences.get(`#${schemaPointer}`) ?? [];
    return (
      componentSchemaPointerPattern.test(schemaPointer) &&
      kinds.length > 0 &&
      kinds.every((kind) => componentUseKinds.includes(kind))
    );
  }

  /**
   * Whether a target-inclusion extension keeps typescript: `false` (unset), a skip list that does
   * not name it, or an `only` list that does. `true` and a malformed value do not (UNCONFIRMED: no
   * source says how a path parameter is left out of a URL).
   */
  private isTypescriptKept(name: string, value: JsonValue | undefined): boolean {
    if (value === false) {
      return true;
    }
    if (value === undefined || !isJsonArray(value)) {
      return false;
    }
    const namesTypescript = value.some(
      (language) =>
        typeof language === 'string' &&
        (nodeTargetSynonyms[language] ?? language) === typescriptTarget,
    );
    return name === onlyExtensionName ? namesTypescript : !namesTypescript;
  }

  /**
   * Whether an extension is a string the SDK model reads as a name: on a request body's schema, its
   * params type's (a body sent whole with no params type reports it, `MethodBindingService`); on a
   * parameter or its own schema, the parameter's.
   */
  private isParamName(site: IExtensionSite, walk: IExtensionWalk): boolean {
    const placements = this.extensionValueService.listNodePlacements(site, walk);
    const isNamePlacement = [
      ExtensionPlacement.requestBodySchema,
      ExtensionPlacement.parameter,
      ExtensionPlacement.parameterSchema,
    ].some((placement) => placements.includes(placement));
    return typeof site.node[site.name] === 'string' && isNamePlacement;
  }

  /** Whether an extension sits on a media type of an operation's success response. */
  private isSuccessMediaType(site: IExtensionSite, walk: IExtensionWalk): boolean {
    const segments = this.specPointerService.parse(site.nodePointer) ?? [];
    const responsePointer = this.specPointerService.format(segments.slice(0, -2));
    return (
      site.kind === SpecNodeKind.mediaType &&
      segments.at(-2) === 'content' &&
      walk.successResponsePointers.has(responsePointer)
    );
  }
}
