import { Ajv, type SchemaObject, type ValidateFunction } from 'ajv';

import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IScriptShimResult } from '../interfaces/i-script-shim-result.js';

/** A string. */
const text: SchemaObject = { type: 'string' };

/** One assertion the script made (`IMonitorAssertionResult`); the shim only ever writes `passed` or `failed`. */
const assertionSchema: SchemaObject = {
  type: 'object',
  required: ['description', 'status', 'expected', 'actual'],
  properties: {
    description: text,
    status: { enum: [MonitorStepStatus.passed, MonitorStepStatus.failed] },
    expected: text,
    actual: text,
  },
  additionalProperties: false,
};

/** The shim's stdout document (`IScriptShimResult`), closed at every level. */
const scriptShimResultSchema: SchemaObject = {
  type: 'object',
  required: ['variables', 'assertions', 'logLines', 'error'],
  properties: {
    variables: { type: 'object', additionalProperties: text },
    assertions: { type: 'array', items: assertionSchema },
    logLines: { type: 'array', items: text },
    error: { type: ['string', 'null'] },
  },
  additionalProperties: false,
};

/** Narrows the parsed stdout of the Runscope shim (`IScriptShimResult`, F48 task 957). */
export const validateScriptShimResult: ValidateFunction<IScriptShimResult> = new Ajv({
  allErrors: true,
  allowUnionTypes: true,
}).compile<IScriptShimResult>(scriptShimResultSchema);
