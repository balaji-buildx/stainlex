import type { ReadmeSectionKind } from '@stainlex/writer-kit';

import type { IReadmeSectionContext } from './i-readme-section-context.js';

/** Writes one section of the README, `null` for one the SDK has no feature for. */
export type ReadmeSectionBuilder = (context: IReadmeSectionContext) => string | null;

/** The builders of the section kinds a service writes. */
export type ReadmeSectionBuilders = Readonly<
  Partial<Record<ReadmeSectionKind, ReadmeSectionBuilder>>
>;

/** A service that writes README sections, and says which kind of section each builder is. */
export interface IReadmeSectionSource {
  /**
   * Lists the section builders of this service.
   *
   * @returns one builder per kind of section the service writes.
   */
  listBuilders(): ReadmeSectionBuilders;
}
