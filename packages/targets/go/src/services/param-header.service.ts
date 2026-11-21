import {
  HttpMethod,
  type IMethodModel,
  ParameterLocation,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { listHeaderFields, listV2BodyFields } from '../constants/go-written-scope.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import { GoParamsEncoding } from '../enums/go-params-encoding.enum.js';
import type { IGoParamsField } from '../interfaces/i-go-params-field.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { GoTypeService } from './go-type.service.js';
import type { ResponseTypeService } from './response-type.service.js';

/**
 * The verbs a method holding header fields alone is pinned on: GET takes them as `query`, DELETE and
 * POST as `body` (A:betafile.go:74, 90, betamessagebatch.go:153@80df704).
 */
const headerOnlyVerbs: readonly HttpMethod[] = [HttpMethod.get, HttpMethod.delete, HttpMethod.post];

/** Why a list of a declared closed enum is refused, in the diagnostic that names it. */
const closedEnumListReason =
  'no pin in A@80df704 or H@8dd4897; the census found 0 of 116 closed enums as list elements';

/** Why a list of an open enum in a JSON body is refused, in the diagnostic that names it. */
const openEnumBodyListReason =
  'no pin in A@80df704 or H@8dd4897: A lists one only as a header, `Betas []AnthropicBeta`, A:betafile.go:217@80df704';

/**
 * The v2 header field rule (task 450): which header fields a params struct holds, and where no pin
 * shows one, so each is written or refused, never dropped; and why a list of an enum in a header or
 * JSON body is refused.
 *
 * @remarks
 * - Every A header field is `Betas []AnthropicBeta \`header:"anthropic-beta,omitzero" json:"-"\``,
 *   optional (A:betafile.go:217@80df704; census: 26 params structs, one header each, last); H has
 *   none. So a header is written only as an optional list of a declared open enum, `[]<OpenEnum>`:
 *   A's element is an open enum written as an alias (A:beta.go:41@80df704, spec
 *   anthropic-04225437-openapi.yml:15163-15166; task 450-E). A list of a declared closed enum has
 *   no pin (the census found 0 of 116 closed enums as list elements) and is refused.
 * - Refused, as unpinned: a scalar, required, nullable or other header; two headers on one method;
 *   a header beside a body constant (no A struct has both, so their order is unknown); and headers
 *   alone on a verb other than GET, DELETE or POST.
 */
export class ParamHeaderService {
  /**
   * @param responseTypeService - finds and classifies declared models.
   * @param goTypeService - names a declared model as the file being written spells it.
   */
  constructor(
    private readonly responseTypeService: ResponseTypeService,
    private readonly goTypeService: GoTypeService,
  ) {}

  /**
   * Writes a header field's Go type.
   *
   * @param field - a header field.
   * @param context - the SDK model and its naming.
   * @returns `[]<OpenEnum>`, or `null` when v2 does not write it.
   */
  toHeaderFieldType(field: IGoParamsField, context: IGoTypeContext): string | null {
    const { type } = field;
    const isOptionalList =
      !field.isRequired && !type.isNullable && type.kind === TypeReferenceKind.array;
    if (!isOptionalList || type.items.kind !== TypeReferenceKind.model || type.items.isNullable) {
      return null;
    }
    const itemKind = this.findModelKind(type.items.name, context);
    const { name } = type.items;
    return itemKind === GoModelKind.openEnum
      ? `[]${this.goTypeService.qualifyModelName(name, name, context)}`
      : null;
  }

  /**
   * Describes each header field whose type v2 writes but whose place no pin shows: one beside a
   * body constant, a second header, or headers alone on a verb other than GET, DELETE or POST.
   *
   * @param method - a written method.
   * @param encoding - its params struct's encoding.
   * @param context - the SDK model and its naming.
   * @returns one description per such header, in the SDK model's order.
   */
  listUnpinnedHeaders(
    method: IMethodModel,
    encoding: GoParamsEncoding,
    context: IGoTypeContext,
  ): string[] {
    const hasConstant = listV2BodyFields(method).some(
      ({ type }) => type.kind === TypeReferenceKind.constant,
    );
    const isAloneOnOtherVerb =
      encoding === GoParamsEncoding.headers && !headerOnlyVerbs.includes(method.httpMethod);
    return listHeaderFields(method).flatMap((header, index) => {
      const subject = `header parameter ${header.wireName}`;
      if (this.toHeaderFieldType(header, context) === null) {
        return [];
      }
      if (hasConstant) {
        return [`${subject} beside a constant (no pin shows one)`];
      }
      if (index > 0) {
        return [`${subject}, a second header (no pin shows two)`];
      }
      return isAloneOnOtherVerb
        ? [`${subject} alone on a ${method.httpMethod} method (no pin shows one)`]
        : [];
    });
  }

  /**
   * Says why a header or JSON body list of a declared enum is not written: a closed enum's list has
   * no pin, and an open enum's has one only as a header.
   *
   * @param location - the parameter's location.
   * @param type - the parameter's type.
   * @param context - the SDK model and its naming.
   * @returns the named shape and reason, or `null` when the parameter is not such a list.
   */
  describeEnumList(
    location: ParameterLocation,
    type: TypeReference,
    context: IGoTypeContext,
  ): string | null {
    const isHeaderOrBody =
      location === ParameterLocation.header || location === ParameterLocation.body;
    if (
      !isHeaderOrBody ||
      type.kind !== TypeReferenceKind.array ||
      type.items.kind !== TypeReferenceKind.model
    ) {
      return null;
    }
    const itemKind = this.findModelKind(type.items.name, context);
    if (itemKind === GoModelKind.enum) {
      return `a list of a declared closed enum (${closedEnumListReason})`;
    }
    const isOpenEnumInBody =
      itemKind === GoModelKind.openEnum && location === ParameterLocation.body;
    return isOpenEnumInBody
      ? `a list of an open enum in a JSON body (${openEnumBodyListReason})`
      : null;
  }

  /**
   * Whether a declared model field is a required open enum in a JSON body, which v2 writes as its
   * alias (`Model Model`, A:message.go:9171@80df704); no pin shows an optional one or another body.
   *
   * @param modelName - the field's declared model.
   * @param isRequired - whether the field is required.
   * @param encoding - the params struct's encoding.
   * @param context - the SDK model and its naming.
   * @returns whether the field is written as the open enum's alias.
   */
  isOpenEnumField(
    modelName: string,
    isRequired: boolean,
    encoding: GoParamsEncoding,
    context: IGoTypeContext,
  ): boolean {
    return (
      isRequired &&
      encoding === GoParamsEncoding.json &&
      this.findModelKind(modelName, context) === GoModelKind.openEnum
    );
  }

  /** What v2 writes a declared model's name as, or `null` when it is not declared or not written. */
  private findModelKind(name: string, context: IGoTypeContext): GoModelKind | null {
    const definition = this.responseTypeService.findModel(name, context);
    return definition === undefined
      ? null
      : this.responseTypeService.toModelKind(definition, context);
  }
}
