import {
  type IPaginationPropertyModel,
  type IPaginationSchemeModel,
  PaginationKind,
  ParameterLocation,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * The page number a `page_number` scheme starts from when neither the request nor the response
 * says: `1` (UNCONFIRMED, D38: Stainless's default is not documented).
 */
const firstPageNumber = 1;

/**
 * Writes how a page class reaches its fields and forms the next page's request (F13 target
 * contract 2 and 3): the body of `nextPageRequestOptions()`, kind by kind.
 *
 * @remarks
 * - **cursor**: resend with the next cursor; with a previous-cursor parameter in the original
 *   request, page backwards with the previous cursor, as the reference SDK's `Page` does with
 *   `before_id`.
 * - **cursor_id**: resend with the last item's ID, or the first item's when the original request
 *   set the previous-ID parameter (lithic-node, S26).
 * - **cursor_url**: request the URL the field or header gives, whose query is authoritative.
 * - **offset**: the start (the response's, else the request's, else 0) plus the items received,
 *   stopping at a total the response states; after an empty page, plus the requested page size.
 * - **page_number**: the current page (the response's, else the request's, else 1) plus one,
 *   stopping at a page count the response states.
 * - **fake_page**: never a next page (UNCONFIRMED, D18).
 *
 * Every kind first stops at a `has_next_page` field equal to `false`. The reference SDK checks
 * `has_more` in `hasNextPage()` instead, which lets `getNextPage()` fetch past the last page;
 * checking it here makes `getNextPage()` raise there, as F13 target contract 4 requires.
 *
 * The parameters travel in the query, or with `param_location: body` in the JSON body. The
 * offset and page-number stop rules are stainlex's contract (F13: UNCONFIRMED against Stainless).
 */
export class PageNavigationService {
  /**
   * @param typeScriptNamingService - writes property keys.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Builds `nextPageRequestOptions()` for one scheme.
   *
   * @param scheme - the scheme.
   * @returns the member.
   */
  buildNextPageMember(scheme: IPaginationSchemeModel): ITypeScriptMember {
    const hasNextField = this.findField(scheme, 'has_next_page');
    const lastPageStop =
      hasNextField === null || scheme.kind === PaginationKind.fakePage
        ? []
        : [`if (${this.renderAccess('this', hasNextField.path)} === false) {`, 'return null;', '}'];
    return {
      docComment: null,
      code: [
        'nextPageRequestOptions(): PageRequestOptions | null {',
        ...lastPageStop,
        ...this.renderNextPageBody(scheme),
        '}',
      ].join('\n'),
    };
  }

  /**
   * Writes the access to a page field, `this.meta?.next`, or to an item's, `item?.id`.
   *
   * @param receiver - what holds the path's first field.
   * @param path - the wire names down to the field.
   * @returns the expression.
   */
  renderAccess(receiver: string, path: readonly string[]): string {
    return path.reduce(
      (expression, wireName, index) =>
        `${expression}${index === 0 && !receiver.endsWith('?') ? '' : '?'}${this.renderMemberAccess(wireName)}`,
      receiver.replace(/\?$/, ''),
    );
  }

  /** Writes the statements of `nextPageRequestOptions()`. */
  private renderNextPageBody(scheme: IPaginationSchemeModel): string[] {
    switch (scheme.kind) {
      case PaginationKind.cursor:
        return this.renderCursor(scheme, 'next_cursor_param', 'next_cursor_field');
      case PaginationKind.cursorId:
        return this.renderCursorId(scheme);
      case PaginationKind.cursorUrl:
        return this.renderCursorUrl(scheme);
      case PaginationKind.offset:
        return this.renderCounted(
          scheme,
          ['offset_count_param', 'offset_count_start_field', 'offset_total_count_field'],
          '0',
          this.renderOffsetStep(scheme),
        );
      case PaginationKind.pageNumber:
        return this.renderCounted(
          scheme,
          ['page_number_param', 'current_page_number_field', 'total_page_count_field'],
          String(firstPageNumber),
          ['const next = start + 1;'],
        );
      case PaginationKind.fakePage:
        return ['return null;'];
    }
  }

  /** Writes the cursor kind: backwards from the previous cursor when asked, else forwards. */
  private renderCursor(
    scheme: IPaginationSchemeModel,
    parameterPurpose: string,
    fieldPurpose: string,
  ): string[] {
    const previousParameter = this.findField(scheme, 'previous_cursor_param');
    const previousField = this.findField(scheme, 'previous_cursor_field');
    const backwards =
      previousParameter === null || previousField === null
        ? []
        : [
            `if (${this.renderRequestValue(scheme, previousParameter)} !== undefined) {`,
            ...this.renderResend(
              scheme,
              previousParameter,
              this.renderAccess('this', previousField.path),
            ),
            '}',
          ];
    return [
      ...backwards,
      ...this.renderResend(
        scheme,
        this.requireField(scheme, parameterPurpose),
        this.renderAccess('this', this.requireField(scheme, fieldPurpose).path),
      ),
    ];
  }

  /** Writes the cursor-ID kind: the first item's ID backwards when asked, else the last item's. */
  private renderCursorId(scheme: IPaginationSchemeModel): string[] {
    const idPath = this.requireField(scheme, 'cursor_item_id').path;
    const previousParameter = this.findField(scheme, 'previous_cursor_id_param');
    const backwards =
      previousParameter === null
        ? []
        : [
            `if (${this.renderRequestValue(scheme, previousParameter)} !== undefined) {`,
            ...this.renderResend(scheme, previousParameter, this.renderAccess('items[0]?', idPath)),
            '}',
          ];
    return [
      'const items = this.getPaginatedItems();',
      ...backwards,
      ...this.renderResend(
        scheme,
        this.requireField(scheme, 'next_cursor_id_param'),
        this.renderAccess('items[items.length - 1]?', idPath),
      ),
    ];
  }

  /** Writes the cursor-URL kind: request the next URL as it is, with no query of its own. */
  private renderCursorUrl(scheme: IPaginationSchemeModel): string[] {
    const field = this.requireField(scheme, 'cursor_url_field');
    return [
      `const url = ${this.renderAccess('this', field.path)};`,
      'if (!url) {',
      'return null;',
      '}',
      'return { ...this.options, path: url, query: null };',
    ];
  }

  /**
   * Writes the offset and page-number kinds: a count from the response, else the request, else
   * the first; the next one; and a stop at a limit the response states.
   *
   * @param purposes - the parameter's, the count field's and the limit field's purposes.
   * @param first - the count when neither side states it.
   * @param nextLines - the statements that declare `next`, the next count, from `start`.
   */
  private renderCounted(
    scheme: IPaginationSchemeModel,
    purposes: readonly [string, string, string],
    first: string,
    nextLines: readonly string[],
  ): string[] {
    const [parameterPurpose, startPurpose, limitPurpose] = purposes;
    const parameter = this.requireField(scheme, parameterPurpose);
    const startField = this.findField(scheme, startPurpose);
    const limitField = this.findField(scheme, limitPurpose);
    const requested = `Number(${this.renderRequestValue(scheme, parameter)} ?? ${first})`;
    const isLast = scheme.kind === PaginationKind.offset ? 'next >= limit' : 'start >= limit';
    return [
      `const start = ${startField === null ? requested : `${this.renderAccess('this', startField.path)} ?? ${requested}`};`,
      ...nextLines,
      ...(limitField === null
        ? []
        : [
            `const limit = ${this.renderAccess('this', limitField.path)};`,
            `if (limit !== null && limit !== undefined && ${isLast}) {`,
            'return null;',
            '}',
          ]),
      ...this.renderReturnWith(scheme, parameter, 'next'),
    ];
  }

  /**
   * Writes how far an offset page advances (ruling T43-c): by the items received, or, after an
   * empty page that `continue_on_empty_items` steps past, by the page size the request asked for
   * (its `max_per_page` parameter). With no page size to step by, an empty page stops paging
   * (UNCONFIRMED, D38), because re-requesting the same offset would never end.
   */
  private renderOffsetStep(scheme: IPaginationSchemeModel): string[] {
    const pageSize = scheme.requestProperties.find(
      ({ paginationPurpose }) => paginationPurpose === 'max_per_page',
    );
    const received = 'this.getPaginatedItems().length';
    return [
      pageSize === undefined
        ? `const step = ${received};`
        : `const step = ${received} || Number(${this.renderRequestValue(scheme, pageSize)} ?? 0);`,
      'if (!(step > 0)) {',
      'return null;',
      '}',
      'const next = start + step;',
    ];
  }

  /** Writes a stop on an empty value, then the request with the value in the parameter. */
  private renderResend(
    scheme: IPaginationSchemeModel,
    parameter: IPaginationPropertyModel,
    value: string,
  ): string[] {
    return [
      `const cursor = ${value};`,
      'if (!cursor) {',
      'return null;',
      '}',
      ...this.renderReturnWith(scheme, parameter, 'cursor'),
    ];
  }

  /** Writes the return of the original request with one parameter set, in the query or the body. */
  private renderReturnWith(
    scheme: IPaginationSchemeModel,
    parameter: IPaginationPropertyModel,
    value: string,
  ): string[] {
    const key = this.typeScriptNamingService.toPropertyKey(parameter.wireName);
    return scheme.paramLocation === ParameterLocation.body
      ? [
          `return { ...this.options, body: { ...(this.options.body as Record<string, unknown> | null | undefined), ${key}: ${value} } };`,
        ]
      : [`return { ...this.options, query: { ...this.options.query, ${key}: ${value} } };`];
  }

  /** Writes the value the original request gave a parameter. */
  private renderRequestValue(
    scheme: IPaginationSchemeModel,
    parameter: IPaginationPropertyModel,
  ): string {
    const holder = scheme.paramLocation === ParameterLocation.body ? 'body' : 'query';
    return `(this.options.${holder} as Record<string, unknown> | null | undefined)?.[${JSON.stringify(parameter.wireName)}]`;
  }

  /** Writes `.name`, or `['name']` for a key that is not an identifier. */
  private renderMemberAccess(wireName: string): string {
    const key = this.typeScriptNamingService.toPropertyKey(wireName);
    return key === wireName ? `.${wireName}` : `[${key}]`;
  }

  /** Finds the field a purpose tags, or `null`. */
  private findField(
    scheme: IPaginationSchemeModel,
    purpose: string,
  ): IPaginationPropertyModel | null {
    return (
      [...scheme.requestProperties, ...scheme.responseProperties].find(
        ({ paginationPurpose }) => paginationPurpose === purpose,
      ) ?? null
    );
  }

  /**
   * Finds the field a purpose the kind cannot page without tags.
   *
   * @throws UnwritableSdkModelException, as an internal guard: the SDK model leaves out a scheme
   *   without one.
   */
  private requireField(scheme: IPaginationSchemeModel, purpose: string): IPaginationPropertyModel {
    const field = this.findField(scheme, purpose);
    if (field === null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `pagination scheme ${scheme.name}`,
        `no ${purpose} field, which a ${scheme.kind} page cannot do without`,
      );
    }
    return field;
  }
}
