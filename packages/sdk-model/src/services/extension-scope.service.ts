import type { SpecPointerService } from '@stainlex/openapi';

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

/** The nodes, beside a declared model's schema, whose deprecation the SDK model reads (F6, F8). */
const deprecationSiteKinds: readonly SpecNodeKind[] = [
  SpecNodeKind.operation,
  SpecNodeKind.property,
  SpecNodeKind.unionVariant,
];

/**
 * Decides whether an honoured extension sits where its scope says it takes effect (F8), so the
 * extension scan reports it only when it is somewhere the SDK model ignores.
 *
 * @remarks
 * Each `HonouredExtensionScope` is one check over the extension's site, the walk's recorded
 * references and the declared models. The scope of an extension that reaches a schema by `$ref`
 * is judged here too, so a rule about where skip and deprecation take effect has one home.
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
    const schemaPointer = this.extensionValueService.toReplacedPointer(site.nodePointer);
    const isDeclaredModelSchema = context.writtenModelReferences.includes(`#${schemaPointer}`);
    const checkByScope: Readonly<Record<HonouredExtensionScope, () => boolean>> = {
      [HonouredExtensionScope.anywhere]: () => true,
      [HonouredExtensionScope.componentSchema]: () =>
        componentSchemaPointerPattern.test(schemaPointer),
      [HonouredExtensionScope.declaredModelSchema]: () => isDeclaredModelSchema,
      [HonouredExtensionScope.deprecationPlacement]: () =>
        this.isDeprecationSite(site, isDeclaredModelSchema),
      [HonouredExtensionScope.targetInclusionPlacement]: () =>
        isDeclaredModelSchema || targetInclusionSiteKinds.includes(site.kind),
      [HonouredExtensionScope.paramName]: () => this.isParamName(site, walk),
      [HonouredExtensionScope.bodyMediaType]: () =>
        site.kind === SpecNodeKind.requestBodyMediaType || this.isSuccessMediaType(site, walk),
      [HonouredExtensionScope.undeclaredSchema]: () => !isDeclaredModelSchema,
    };
    return checkByScope[scope]();
  }

  /** Whether a node reads a deprecation: a declared model's schema, an operation, a property or a variant. */
  private isDeprecationSite(site: IExtensionSite, isDeclaredModelSchema: boolean): boolean {
    return isDeclaredModelSchema || deprecationSiteKinds.includes(site.kind);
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
