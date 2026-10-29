import type { IStainlessConfig } from '@stainlex/config';
import type { ISdkModel } from '@stainlex/sdk-model';

/**
 * The acme M0 fixture, built through the real pipeline, for the artefact specs.
 */
export interface IAcmeFixture {
  /** The fixture directory, with a trailing slash. */
  directory: string;
  /** The validated `stainless.yml`. */
  config: IStainlessConfig;
  /** The SDK model built from the config and the spec. */
  model: ISdkModel;
}
