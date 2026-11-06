import type { ConvertInputOptions } from 'swagger2openapi';

/**
 * The options stainlex gives `swagger2openapi`, typed from the converter's own option list plus
 * `warnOnly`, which the converter reads but its published typings omit.
 */
export interface ISwagger2ConvertOptions extends Partial<ConvertInputOptions> {
  /** `false`: a problem in the Swagger document is an error, never an `x-s2o-warning` in the output. */
  warnOnly: boolean;
}
