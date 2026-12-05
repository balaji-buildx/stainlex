/**
 * The two texts one adoption build reads (task 641): the OpenAPI spec and the `stainless.yml`.
 */
export interface IAdoptionInputs {
  /** The spec's text. */
  specText: string;
  /** The config's text. */
  configText: string;
}
