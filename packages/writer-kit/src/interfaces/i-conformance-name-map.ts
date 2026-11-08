import type { IConformanceMethodName } from './i-conformance-method-name.js';
import type { IConformanceNamePair } from './i-conformance-name-pair.js';

/**
 * Every neutral name a scenario may use against one generated SDK, mapped to that SDK's own names.
 *
 * @remarks
 * A target's conformance driver writes it as `conformance/name-map.json` beside the fixture's SDK, from
 * the SDK model and the writer's own naming (D77), and the driver reads it at run time.
 */
export interface IConformanceNameMap {
  /** The client options, model options first and the built-ins after. */
  clientOptions: IConformanceNamePair[];
  /** The per-request options. */
  requestOptions: IConformanceNamePair[];
  /** The methods, one per written method. */
  methods: IConformanceMethodName[];
}
