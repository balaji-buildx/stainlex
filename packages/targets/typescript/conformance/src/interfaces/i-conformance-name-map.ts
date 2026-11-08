import type { IConformanceMethodName } from './i-conformance-method-name';
import type { IConformanceNamePair } from './i-conformance-name-pair';

/**
 * The contents of `conformance/name-map.json`: every neutral name a scenario may use, mapped to the
 * SDK's own names.
 *
 * @remarks
 * Mirrors writer-kit's `IConformanceNameMap` (see `i-conformance-name-pair.ts`).
 */
export interface IConformanceNameMap {
  /** The client options. */
  clientOptions: IConformanceNamePair[];
  /** The per-request options. */
  requestOptions: IConformanceNamePair[];
  /** The methods. */
  methods: IConformanceMethodName[];
}
