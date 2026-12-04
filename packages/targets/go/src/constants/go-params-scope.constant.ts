import {
  type IMethodModel,
  type IModelDefinition,
  ModelWireUse,
  RequestEncoding,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { GoParamsEncoding } from '../enums/go-params-encoding.enum.js';
import type { IGoParamsScope } from '../interfaces/i-go-params-scope.js';
import { listEncodedFields, listV2BodyFields } from './go-written-scope.constant.js';

/** How the v2 params forms of a struct are written, for a params form's own fields. */
const paramFormScope: IGoParamsScope = {
  encoding: GoParamsEncoding.json,
  inlineEnumOwner: null,
  isDeclaringInlineEnums: false,
};

/**
 * The scope of a declared model's params form: a JSON body whose inline enums are the response
 * struct's, `<Model><Field>`, when responses use the model too and declare every such enum (no
 * write-only one), and refused otherwise (no pin shows a request-only model's inline enum on v2).
 *
 * @param definition - a declared object model used in requests.
 * @returns the scope.
 */
export function toParamFormScope(definition: IModelDefinition): IGoParamsScope {
  const hasWriteOnlyEnum = definition.properties.some(
    ({ type, isWriteOnly }) => isWriteOnly && type.kind === TypeReferenceKind.enum,
  );
  return definition.wireUse === ModelWireUse.both && !hasWriteOnlyEnum
    ? { ...paramFormScope, inlineEnumOwner: definition.name }
    : paramFormScope;
}

/**
 * The scope of a method's params struct: a multipart or JSON body when it has body fields, else
 * the query string when it has query fields, else header fields alone; its inline enums are its
 * own, `<Params><Field>` (H:instance.go:1460, 1571@8dd4897).
 *
 * @param method - a written method.
 * @param typeName - its params type's name.
 * @returns the scope.
 */
export function toMethodScope(method: IMethodModel, typeName: string): IGoParamsScope {
  const isMultipart = method.requestEncoding === RequestEncoding.multipart;
  const bodyEncoding = isMultipart ? GoParamsEncoding.multipart : GoParamsEncoding.json;
  const encodedEncoding =
    listV2BodyFields(method).length > 0 ? bodyEncoding : GoParamsEncoding.query;
  return {
    encoding: listEncodedFields(method).length > 0 ? encodedEncoding : GoParamsEncoding.headers,
    inlineEnumOwner: typeName,
    isDeclaringInlineEnums: true,
  };
}

/**
 * Whether a field's Go type is a bare primitive, which alone has no `omitzero`: in all 30 of H's
 * required params fields outside the path, the 22 bare primitives have none and the 8 others have it
 * (`Kind SnapshotKind \`json:"kind,omitzero" api:"required"\``, H:instancesnapshot.go:70@8dd4897).
 *
 * @param goType - the field's Go type.
 * @returns whether it is a bare primitive.
 */
export function isBarePrimitive(goType: string): boolean {
  return ['string', 'int64', 'float64', 'bool'].includes(goType);
}
