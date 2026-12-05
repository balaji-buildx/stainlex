import type { IGoParamsField } from './i-go-params-field.js';
import type { IGoParamsScope } from './i-go-params-scope.js';

/** A v2 params struct to write: a method's `<Resource><Method>Params`, or a model's `<Model>Param`. */
export interface IGoParamsStruct extends IGoParamsScope {
  /** Its type name. */
  typeName: string;
  /** Its doc comment's lines, already wrapped. */
  docLines: readonly string[];
  /** Its fields, in the SDK model's order. */
  fields: readonly IGoParamsField[];
  /**
   * Whether its method also takes a raw body (`findRawBody`), so its query struct declares
   * `MarshalMultipart` before `URLQuery`, as H's `VolumeNewFromArchiveParams`
   * (H:volume.go:185-222@8dd4897).
   */
  isBesideRawBody: boolean;
}
