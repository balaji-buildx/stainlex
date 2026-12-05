import type { ISpecComponents } from './i-spec-components.js';

/** The part of an OpenAPI document that names its schema components. */
export interface ISpecComponentSchemas {
  /** The document's `components`; absent when it declares none. */
  components?: ISpecComponents;
}
