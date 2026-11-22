import {
  type IModelDefinition,
  type IParameterModel,
  ParameterLocation,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import type { IPythonCodeBlock } from '../interfaces/i-python-code-block.js';
import type { IPythonHeaderArgument } from '../interfaces/i-python-header-argument.js';
import { pythonImports } from './python-imports.constant.js';

/**
 * Says whether a type is a string of no format or a string enum.
 *
 * @param type - the type.
 * @returns `true` for such a scalar.
 */
function isStringScalar(type: TypeReference): boolean {
  if (type.kind === TypeReferenceKind.enum) {
    return type.primitive === PrimitiveKind.string;
  }
  return (
    type.kind === TypeReferenceKind.primitive &&
    type.primitive === PrimitiveKind.string &&
    type.format === null
  );
}

/**
 * Says whether an item reads as itself through `str(e)`: a string of no format, a string enum, a
 * union of such items, or a declared model aliasing one (A's `AnthropicBetaParam`, a string or a
 * literal, `A types/anthropic_beta_param.py:10-34@40155da`).
 *
 * @param type - the item.
 * @param modelsByName - the written models, which a model item is looked up in.
 * @returns `true` for such an item.
 */
function isStringItem(
  type: TypeReference,
  modelsByName: ReadonlyMap<string, IModelDefinition>,
): boolean {
  if (type.isNullable) {
    return false;
  }
  if (type.kind === TypeReferenceKind.union) {
    return type.variants.every((variant) => isStringItem(variant.type, modelsByName));
  }
  if (type.kind === TypeReferenceKind.model) {
    const aliased = modelsByName.get(type.name)?.nonObjectType ?? null;
    return aliased !== null && isStringItem(aliased, modelsByName);
  }
  return isStringScalar(type);
}

/**
 * Says whether the writer sends a header parameter itself (M5a task 478): the one shape a pinned
 * Python SDK shows, A's `betas` (`A resources/models.py:48,77-80@40155da`). That is an optional list
 * of string items, renamed by `x-stainless-param` (its Python name differs from the header's),
 * joined with commas. Every other header parameter (a scalar, a required one, one not renamed, a
 * list of other items) stays refused as `a header parameter`, re-owned on F22 (task 436).
 *
 * @param parameter - the parameter, named as written.
 * @param modelsByName - the written models.
 * @returns `true` for a header parameter written as A writes `betas`.
 */
export function isJoinedHeaderList(
  parameter: IParameterModel,
  modelsByName: ReadonlyMap<string, IModelDefinition>,
): boolean {
  const { location, isRequired, name, wireName, type } = parameter;
  return (
    location === ParameterLocation.header &&
    !isRequired &&
    name !== wireName &&
    type.kind === TypeReferenceKind.array &&
    !type.isNullable &&
    isStringItem(type.items, modelsByName)
  );
}

/**
 * Writes the merge of a header argument into `extra_headers`: its items joined with commas when
 * given, the caller's own headers winning (`A resources/models.py:77-80@40155da`). It follows the
 * `Accept` line of a binary response (`A resources/beta/files.py:215-216@40155da`).
 *
 * @param argument - the header argument.
 * @returns the lines, indented as a method body, and the helpers they call.
 */
export function renderHeaderMerge(argument: IPythonHeaderArgument): IPythonCodeBlock {
  const { name, wireName } = argument;
  const joined = `",".join(str(e) for e in ${name}) if is_given(${name}) else not_given`;
  return {
    lines: [
      '        extra_headers = {',
      `            **strip_not_given({${JSON.stringify(wireName)}: ${joined}}),`,
      '            **(extra_headers or {}),',
      '        }',
    ],
    imports: [pythonImports.stripNotGiven, pythonImports.isGiven, pythonImports.notGiven],
  };
}
