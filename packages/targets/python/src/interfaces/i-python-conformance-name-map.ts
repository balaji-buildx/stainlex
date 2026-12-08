import type { IConformanceNameMap } from '@stainlex/writer-kit';

import type { IPythonConformanceMethodName } from './i-python-conformance-method-name.js';

/**
 * The Python SDK's conformance name map, `conformance/name-map.json`: the shared name map whose
 * methods also carry their keywords.
 */
export interface IPythonConformanceNameMap extends IConformanceNameMap {
  /** The methods, one per written HTTP or webhook-unwrap method. */
  methods: IPythonConformanceMethodName[];
}
