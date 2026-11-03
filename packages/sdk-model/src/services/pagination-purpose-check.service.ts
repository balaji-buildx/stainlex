import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import {
  commonPaginationPurposes,
  kindPaginationPurposes,
  requiredKindPaginationPurposes,
} from '../constants/pagination-kind-purposes.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IPaginationPropertyModel } from '../interfaces/i-pagination-property-model.js';
import type { IPaginationSchemeModel } from '../interfaces/i-pagination-scheme-model.js';
import type { ISchemaFinding } from '../interfaces/i-schema-finding.js';

/** The purpose a request parameter's name ends in; every other purpose is a response field's. */
const requestPurposeSuffix = '_param';

/** The purpose that sits on each item rather than on the page. */
const itemFieldPurpose = 'cursor_item_id';

/** The purpose either side may carry: the page size is sent, and some APIs echo it. */
const eitherSidePurpose = 'max_per_page';

/**
 * Checks a pagination scheme's purposes (F13), reporting each problem at its config key with F13's
 * codes, all Errors:
 * - a purpose the scheme's kind does not use, on the wrong side (a `*_param` in the response), or
 *   off its place (`cursor_item_id` not on the item, any other on it): `Pagination/UnusedPurposeConfig`;
 * - a purpose given twice: `Pagination/DuplicatePurpose`;
 * - `items` that is not an array: `Pagination/UnsupportedItemsSchemaType`;
 * - `has_next_page` that is not a boolean: `Pagination/ExpectedHasNextPageToBeBoolean`;
 * - no `items`, or none of what fetches the kind's next page: `Config/NotYetHonoured`, because
 *   stainlex does not infer an untagged field's purpose (UNCONFIRMED, D38).
 */
export class PaginationPurposeCheckService {
  /**
   * @param keyPathService - writes the config key paths findings are located at.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Checks one scheme.
   *
   * @param scheme - the scheme, its fields read.
   * @param tokens - the scheme's config key, for example `pagination[0]`.
   * @param context - the config document and the collector.
   * @returns `true` when the scheme can page, `false` when an Error was raised.
   */
  checkScheme(
    scheme: IPaginationSchemeModel,
    tokens: readonly string[],
    context: IModelDeclarationContext,
  ): boolean {
    const allowed = [
      ...commonPaginationPurposes,
      ...(kindPaginationPurposes.get(scheme.kind) ?? []),
    ];
    const seen: string[] = [];
    let isValid = true;
    for (const property of [...scheme.requestProperties, ...scheme.responseProperties]) {
      const purpose = property.paginationPurpose;
      if (purpose !== null) {
        const isRequest = scheme.requestProperties.includes(property);
        const finding = this.checkProperty(property, isRequest, allowed, seen);
        seen.push(purpose);
        if (finding !== null) {
          this.report(context, finding);
          isValid = false;
        }
      }
    }
    return this.checkRequiredPurposes(scheme, tokens, seen, context) && isValid;
  }

  /**
   * Raises one finding located at a config key path.
   *
   * @param context - the config document and the collector.
   * @param finding - the finding; its `jsonPointer` holds the config key path.
   */
  report(context: IModelDeclarationContext, finding: ISchemaFinding): void {
    context.collector.add({
      code: finding.code,
      severity: finding.severity,
      message: finding.message,
      location: {
        spec: null,
        config: context.configDocument.positions.positionOf(finding.jsonPointer),
      },
      target: null,
      fix: finding.fix,
    });
  }

  /** Checks one purposed field, returning its finding or `null`. */
  private checkProperty(
    property: IPaginationPropertyModel,
    isRequest: boolean,
    allowed: readonly string[],
    seen: readonly string[],
  ): ISchemaFinding | null {
    const purpose = property.paginationPurpose ?? '';
    const purposeKey = `${property.specPointer}.x-stainless-pagination-property.purpose`;
    const isSideValid =
      purpose === eitherSidePurpose || purpose.endsWith(requestPurposeSuffix) === isRequest;
    const isPlaceValid = (purpose === itemFieldPurpose) === property.isItemField;
    if (!allowed.includes(purpose) || !isSideValid || !isPlaceValid) {
      return this.toFinding(
        'Pagination/UnusedPurposeConfig',
        purposeKey,
        `The purpose ${purpose} is not used here: this scheme's kind, the ${isRequest ? 'request' : 'response'} or this place does not take it.`,
      );
    }
    if (seen.includes(purpose)) {
      return this.toFinding(
        'Pagination/DuplicatePurpose',
        purposeKey,
        `The purpose ${purpose} is already given to another field of this scheme.`,
      );
    }
    return this.checkPurposeType(property, purpose);
  }

  /** Checks the type `items` and `has_next_page` need. */
  private checkPurposeType(
    property: IPaginationPropertyModel,
    purpose: string,
  ): ISchemaFinding | null {
    const typeKey = `${property.specPointer}.type`;
    const { type } = property;
    if (purpose === 'items' && type.kind !== TypeReferenceKind.array) {
      return this.toFinding(
        'Pagination/UnsupportedItemsSchemaType',
        typeKey,
        'The items field must be an array.',
      );
    }
    const isBoolean =
      type.kind === TypeReferenceKind.primitive && type.primitive === PrimitiveKind.boolean;
    if (purpose === 'has_next_page' && !isBoolean) {
      return this.toFinding(
        'Pagination/ExpectedHasNextPageToBeBoolean',
        typeKey,
        'The has_next_page field must be a boolean.',
      );
    }
    return null;
  }

  /**
   * Reports, once at the scheme, each purpose the scheme cannot page without that no field has.
   *
   * @returns `true` when none is missing.
   */
  private checkRequiredPurposes(
    scheme: IPaginationSchemeModel,
    tokens: readonly string[],
    seen: readonly string[],
    context: IModelDeclarationContext,
  ): boolean {
    const missing = ['items', ...(requiredKindPaginationPurposes.get(scheme.kind) ?? [])].filter(
      (purpose) => !seen.includes(purpose),
    );
    if (missing.length > 0) {
      this.report(context, {
        code: 'Config/NotYetHonoured',
        severity: DiagnosticSeverity.error,
        message: `The ${scheme.kind} scheme ${scheme.name} tags no field with ${missing.join(', ')}; inferring an untagged field's purpose is not honoured yet (F13), so the scheme is not built.`,
        jsonPointer: this.keyPathService.format(tokens),
        fix: `Tag the fields with x-stainless-pagination-property: { purpose: ${missing[0] ?? ''} }.`,
      });
    }
    return missing.length === 0;
  }

  /** Builds one Error finding. */
  private toFinding(code: string, jsonPointer: string, message: string): ISchemaFinding {
    return { code, severity: DiagnosticSeverity.error, message, jsonPointer, fix: null };
  }
}
