import {
  HttpMethod,
  type IMethodModel,
  type IPaginationPropertyModel,
  type IPaginationSchemeModel,
  type IResourceModel,
  PaginationKind,
  ParameterLocation,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import type { IUnwritableShape } from '@stainlex/writer-kit';

import {
  goAutoPagingSuffix,
  goPageMemberNames,
  goPaginationFixedNames,
  goPaginationPackageName,
  goPaginationPackageScope,
} from '../constants/go-pagination.constant.js';
import { goPhase3Owner, toGoNotYetWrittenShape } from '../constants/go-written-scope.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoDeclaredName } from '../interfaces/i-go-declared-name.js';
import type {
  IGoPageField,
  IGoPagedTypes,
  IGoPageScheme,
  IGoPageSchemeResolution,
} from '../interfaces/i-go-page-scheme.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoTypeService } from './go-type.service.js';
import type { ResponseTypeService } from './response-type.service.js';

/** The response purposes a page holds besides its items and `has_next_page`. */
const cursorFieldPurposes: readonly string[] = ['next_cursor_field', 'previous_cursor_field'];

/**
 * Decides which pagination schemes and paged methods the Go writer writes, and names their types.
 *
 * @remarks
 * Written: a v2 `cursor` scheme whose next-page parameter is a query string, whose response holds
 * the items, `has_next_page` and one or two string cursors at the top level, and which stops on an
 * empty page. That is all three of A's page types (`Page`, with its previous cursor, `TokenPage` and
 * `PageCursor`: A:packages/pagination/pagination.go:21-350@80df704), and no pin shows another form
 * on v2. Refused, each by name: every other page kind (L's `cursor_id` and `fake_page` are v1,
 * L:pagination.go:14-225@008aeaf), a body parameter, `continue_on_empty_items`, and any nested,
 * per-item, header or top-level-array field. Every v1 paged method is refused, split by scheme
 * (`listV1Shapes`, task 464). The type's name is
 * the scheme's name in PascalCase; the rule is UNCONFIRMED (go-observed item 10).
 */
export class PaginationSchemeService {
  /**
   * @param goNamingService - names the page types and their fields.
   * @param goTypeService - types the fields and qualifies the item.
   * @param responseTypeService - says whether the item is a written object model.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly goTypeService: GoTypeService,
    private readonly responseTypeService: ResponseTypeService,
  ) {}

  /**
   * Resolves a scheme to its page, or says why it is not written.
   *
   * @param scheme - a configured scheme.
   * @param context - the SDK model and its naming.
   * @returns the resolution.
   */
  resolveScheme(scheme: IPaginationSchemeModel, context: IGoTypeContext): IGoPageSchemeResolution {
    const problems = this.listSchemeProblems(scheme);
    const items = this.findResponse(scheme, 'items');
    const hasNext = this.findResponse(scheme, 'has_next_page');
    const next = this.findResponse(scheme, 'next_cursor_field');
    const nextParam = this.findRequest(scheme, 'next_cursor_param');
    if (
      problems.length > 0 ||
      items === undefined ||
      hasNext === undefined ||
      next === undefined ||
      nextParam === undefined
    ) {
      return { page: null, problems };
    }
    const previous = this.findResponse(scheme, 'previous_cursor_field');
    const previousParam = this.findRequest(scheme, 'previous_cursor_param');
    const toName = (wireName: string): string =>
      this.goNamingService.toExportedName(wireName, context.namingContext);
    const page: IGoPageScheme = {
      typeName: toName(scheme.name),
      fields: scheme.responseProperties.map((property) => this.toField(property, toName)),
      itemsFieldName: toName(items.wireName),
      hasNextFieldName: toName(hasNext.wireName),
      next: { fieldName: toName(next.wireName), paramName: nextParam.wireName },
      previous:
        previous === undefined || previousParam === undefined
          ? null
          : { fieldName: toName(previous.wireName), paramName: previousParam.wireName },
    };
    return { page, problems };
  }

  /**
   * Resolves every written scheme, in config order.
   *
   * @param context - the SDK model and its naming.
   * @returns the pages of the schemes that resolve.
   */
  listPages(context: IGoTypeContext): IGoPageScheme[] {
    return context.model.paginationSchemes.flatMap((scheme) => {
      const { page } = this.resolveScheme(scheme, context);
      return page === null ? [] : [page];
    });
  }

  /**
   * Lists what a paginated method has that the writer does not write.
   *
   * @param method - a written method.
   * @param context - the SDK model and its naming.
   * @returns the reasons; empty for a method that is not paginated, that is written, or that is on
   *   v1 (`listV1Shapes` refuses those).
   */
  listUnwrittenMethodParts(method: IMethodModel, context: IGoTypeContext): string[] {
    const { pagination } = method;
    if (pagination === null || context.namingContext.surface === GoSurface.v1) {
      return [];
    }
    const scheme = context.model.paginationSchemes.find(
      ({ name }) => name === pagination.schemeName,
    );
    const { itemType } = pagination;
    const isWrittenItem =
      itemType.kind === TypeReferenceKind.model &&
      !itemType.isNullable &&
      this.isObjectModel(itemType.name, context);
    return [
      ...(scheme === undefined
        ? [`pagination scheme ${pagination.schemeName}, which is not configured`]
        : this.resolveScheme(scheme, context).problems.map(
            (problem) => `pagination scheme ${scheme.name}: ${problem}`,
          )),
      ...(isWrittenItem ? [] : ['pagination of an item that is not a declared object model']),
      ...(method.httpMethod === HttpMethod.get ? [] : ['pagination on a verb other than GET']),
    ];
  }

  /**
   * Refuses a paged method on v1, which writes no page types or auto-pager yet (task 464).
   *
   * @remarks
   * v1 query params structs are written (task 457), so they no longer block paging. What remains
   * splits by scheme (task 464 review, finding 2):
   * - **L's form is a writer gap**, owned by follow-up 464-P (M5, F23). That form is a forward
   *   `cursor_id` page sent in the query: `starting_after` from the last item's id, the items and
   *   `has_more`, and nothing else (L:pagination.go:14-120@008aeaf).
   * - **Every other scheme is an evidence gap**, owned by phase 3. That includes a next-cursor field
   *   with `has_more`, which K shows without `has_more` (K:pagination.go:255-354@4b86a0d) and L only
   *   with `cursor_id`.
   *
   * @param resource - the method's resource.
   * @param method - a written method.
   * @param context - the SDK model and its naming.
   * @returns the one refusal of a paged method on v1; none for any other method.
   */
  listV1Shapes(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoTypeContext,
  ): IUnwritableShape[] {
    const { pagination } = method;
    if (pagination === null || context.namingContext.surface !== GoSurface.v1) {
      return [];
    }
    const subject = `method ${resource.name}.${method.name}: pagination scheme ${pagination.schemeName} on v1`;
    const scheme = context.model.paginationSchemes.find(
      ({ name }) => name === pagination.schemeName,
    );
    if (scheme === undefined) {
      return [
        toGoNotYetWrittenShape(`${subject}, which is not configured`, method.specPointer, null),
      ];
    }
    return [
      this.isPinnedV1Scheme(scheme)
        ? toGoNotYetWrittenShape(
            `${subject}, a forward cursor_id page, whose page types and auto-pager v1 does not write yet (follow-up 464-P)`,
            method.specPointer,
            null,
          )
        : toGoNotYetWrittenShape(
            `${subject}, a ${scheme.kind} page in a form no pinned v1 Go SDK shows whole (only L's forward cursor_id page is pinned, L:pagination.go:14-120@008aeaf)`,
            method.specPointer,
            null,
            goPhase3Owner,
          ),
    ];
  }

  /**
   * Names the types a paged method returns.
   *
   * @param method - a paginated method `listUnwrittenMethodParts` let through.
   * @param context - the SDK model and its naming.
   * @returns the page, the auto-pager and its constructor, qualified by the package.
   */
  toPagedTypes(method: IMethodModel, context: IGoTypeContext): IGoPagedTypes {
    const typeName = this.goNamingService.toExportedName(
      method.pagination?.schemeName ?? '',
      context.namingContext,
    );
    const itemType = method.pagination?.itemType;
    const itemName = itemType?.kind === TypeReferenceKind.model ? itemType.name : '';
    const item = this.goTypeService.qualifyModelName(itemName, itemName, context);
    const qualified = `${goPaginationPackageName}.${typeName}`;
    return {
      pageType: `${qualified}[${item}]`,
      autoPagerType: `${qualified}AutoPager[${item}]`,
      autoPagerConstructor: `${goPaginationPackageName}.New${typeName}AutoPager`,
    };
  }

  /**
   * Names a paged method's auto-paging twin: the method's name and `AutoPaging`
   * (A:messagebatch.go:105@80df704; K:user.go:169@4b86a0d). Every pin names a paged `list`
   * or `list_*` method; the twin of a paged method named otherwise is UNCONFIRMED.
   *
   * @param method - a paginated method.
   * @param context - the SDK model and its naming.
   * @returns for example `ListAutoPaging`.
   */
  toAutoPagingMethodName(method: IMethodModel, context: IGoTypeContext): string {
    const methodName = this.goNamingService.toMethodName(method.name, context.namingContext);
    return `${methodName}${goAutoPagingSuffix}`;
  }

  /**
   * Lists the names the pagination package declares, for the name-clash check: each page type, its
   * auto-pager and constructor, the aliases, and each page's members.
   *
   * @param context - the SDK model and its naming.
   * @returns the names; none when no scheme is written.
   */
  listDeclaredNames(context: IGoTypeContext): IGoDeclaredName[] {
    const pages = this.listPages(context);
    if (pages.length === 0) {
      return [];
    }
    return [
      ...goPaginationFixedNames.map((name) => ({
        scope: goPaginationPackageScope,
        name,
        source: 'the page file',
      })),
      ...pages.flatMap(({ typeName, fields }) => {
        const source = `pagination scheme ${typeName}`;
        const members = [...fields.map(({ fieldName }) => fieldName), ...goPageMemberNames];
        return [
          ...[typeName, `${typeName}AutoPager`, `New${typeName}AutoPager`].map((name) => ({
            scope: goPaginationPackageScope,
            name,
            source,
          })),
          ...members.map((name) => ({ scope: `type ${typeName}`, name, source })),
        ];
      }),
    ];
  }

  /** What is wrong with a scheme's kind, location and fields. */
  private listSchemeProblems(scheme: IPaginationSchemeModel): string[] {
    const hasPreviousField = this.findResponse(scheme, 'previous_cursor_field') !== undefined;
    const hasPreviousParam = this.findRequest(scheme, 'previous_cursor_param') !== undefined;
    const fieldProblems = [...scheme.responseProperties, ...scheme.requestProperties]
      .filter(
        ({ path, isItemField, fromHeader, isTopLevelArray }) =>
          path.length > 1 || isItemField || fromHeader !== null || isTopLevelArray,
      )
      .map(
        ({ wireName }) =>
          `field ${wireName} is nested, per item, from a header or a top-level array`,
      );
    return [
      ...(scheme.kind === PaginationKind.cursor
        ? []
        : [`a page of kind ${scheme.kind} is not written`]),
      ...(scheme.paramLocation === ParameterLocation.query
        ? []
        : ['next-page parameters sent in the body']),
      ...(scheme.continuesOnEmptyItems ? ['continue_on_empty_items'] : []),
      ...(this.findResponse(scheme, 'has_next_page') === undefined
        ? ['no has_next_page field']
        : []),
      ...(hasPreviousField === hasPreviousParam
        ? []
        : ['a previous cursor field without its parameter, or the reverse']),
      ...fieldProblems,
      ...this.listFieldTypeProblems(scheme),
    ];
  }

  /** The fields whose type or purpose no pin shows: items an array, cursors strings, has_next_page a boolean. */
  private listFieldTypeProblems(scheme: IPaginationSchemeModel): string[] {
    const responseProblems = scheme.responseProperties
      .filter((property) => !this.isWrittenResponseField(property))
      .map(
        ({ wireName, paginationPurpose, type }) =>
          `field ${wireName} of purpose ${paginationPurpose ?? 'none'} and type ${this.describeType(type)}`,
      );
    const requestProblems = scheme.requestProperties
      .filter(({ paginationPurpose }) => paginationPurpose?.endsWith('_cursor_param') === true)
      .filter(({ type }) => this.goTypeService.toPrimitiveType(type) !== 'string')
      .map(({ wireName }) => `cursor parameter ${wireName} that is not a string`);
    return [...responseProblems, ...requestProblems];
  }

  /** A type's kind for a refusal, a primitive by its own name. */
  private describeType(type: IPaginationPropertyModel['type']): string {
    return type.kind === TypeReferenceKind.primitive ? type.primitive : type.kind;
  }

  /** Whether a response field is one a pin shows, by its purpose and type. */
  private isWrittenResponseField(property: IPaginationPropertyModel): boolean {
    const goType = this.goTypeService.toPrimitiveType(property.type);
    const purpose = property.paginationPurpose ?? '';
    return (
      (purpose === 'items' && property.type.kind === TypeReferenceKind.array) ||
      (purpose === 'has_next_page' && goType === 'bool') ||
      (cursorFieldPurposes.includes(purpose) && goType === 'string')
    );
  }

  /**
   * Whether a scheme is L's v1 page exactly: `cursor_id` in the query, without
   * `continue_on_empty_items`, whose request is only `next_cursor_id_param` and whose response is
   * only the items, `has_next_page` and the per-item `cursor_item_id`, none nested, from a header or
   * a top-level array (L:pagination.go:14-120@008aeaf).
   */
  private isPinnedV1Scheme(scheme: IPaginationSchemeModel): boolean {
    const toPurposes = (properties: readonly IPaginationPropertyModel[]): string =>
      properties
        .map(({ paginationPurpose }) => paginationPurpose ?? '')
        .sort()
        .join(',');
    const hasPlainFields = [...scheme.requestProperties, ...scheme.responseProperties].every(
      ({ path, fromHeader, isTopLevelArray }) =>
        path.length === 1 && fromHeader === null && !isTopLevelArray,
    );
    return (
      scheme.kind === PaginationKind.cursorId &&
      scheme.paramLocation === ParameterLocation.query &&
      !scheme.continuesOnEmptyItems &&
      hasPlainFields &&
      toPurposes(scheme.requestProperties) === 'next_cursor_id_param' &&
      toPurposes(scheme.responseProperties) === 'cursor_item_id,has_next_page,items'
    );
  }

  private findResponse(
    scheme: IPaginationSchemeModel,
    purpose: string,
  ): IPaginationPropertyModel | undefined {
    return scheme.responseProperties.find(({ paginationPurpose }) => paginationPurpose === purpose);
  }

  private findRequest(
    scheme: IPaginationSchemeModel,
    purpose: string,
  ): IPaginationPropertyModel | undefined {
    return scheme.requestProperties.find(({ paginationPurpose }) => paginationPurpose === purpose);
  }

  /** A response property as a page field: the items are the page's type parameter `T` in a list. */
  private toField(
    property: IPaginationPropertyModel,
    toName: (wireName: string) => string,
  ): IGoPageField {
    return {
      wireName: property.wireName,
      fieldName: toName(property.wireName),
      goType:
        property.paginationPurpose === 'items'
          ? '[]T'
          : (this.goTypeService.toPrimitiveType(property.type) ?? ''),
      isNullable: property.type.isNullable,
    };
  }

  /** Whether a name is a declared object model v2 writes. */
  private isObjectModel(name: string, context: IGoTypeContext): boolean {
    const definition = this.responseTypeService.findModel(name, context);
    return (
      definition !== undefined &&
      this.responseTypeService.toModelKind(definition, context) === GoModelKind.object
    );
  }
}
