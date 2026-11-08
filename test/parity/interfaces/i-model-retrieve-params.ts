/**
 * The params of `models.retrieve`: its header parameters, which the cases do not send.
 */
export interface IModelRetrieveParams {
  /** The `anthropic-beta` header, which the SDK names `betas`. */
  betas?: readonly string[];
}
