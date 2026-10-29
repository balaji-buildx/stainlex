import type { IStainlessConfig } from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';
import type { ISdkModel } from '@stainlex/sdk-model';

/**
 * The acme M0 fixture, built through the real pipeline, for the artefact specs.
 */
export interface IAcmeFixture {
  /** The fixture directory, with a trailing slash. */
  directory: string;
  /** The validated `stainless.yml`. */
  config: IStainlessConfig;
  /** The loaded OpenAPI spec, with its raw bytes. */
  spec: ISpecDocument;
  /** The SDK model built from the config and the spec. */
  model: ISdkModel;
}
