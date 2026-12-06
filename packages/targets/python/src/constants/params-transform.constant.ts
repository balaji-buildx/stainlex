import { ParameterLocation } from '@stainlex/sdk-model';

import type { IPythonAnnotation } from '../interfaces/i-python-annotation.js';
import type { IResourceMethodParts } from '../interfaces/i-resource-method-parts.js';
import type { IResourceStreamParts } from '../interfaces/i-resource-stream-parts.js';
import { pythonImports } from './python-imports.constant.js';

/**
 * Writes the params transform of the keyword arguments a method sends in one location:
 * `maybe_transform({...}, x_params.XParams)` (`O resources/arrival_and_departure.py:78-97@b90fe1f`),
 * awaited through `async_maybe_transform` in an awaited async twin
 * (`I resources/embeddings.py:194-196@12b6674`); for a streaming method, the type picked by the
 * discriminator (`A resources/completions.py:395-410@40155da`); `body` itself for an upload. A keyword
 * path parameter travels in the path alone, as its location is `path`.
 *
 * @param parts - the method.
 * @param stream - the stream a param switches on, or `null`.
 * @param isAwaited - whether the call is awaited: the async twin's, unless it is paginated.
 * @param location - the body or the query.
 * @returns the transform, empty when the method sends no keyword argument there.
 */
function renderParamsTransform(
  parts: IResourceMethodParts,
  stream: IResourceStreamParts | null,
  isAwaited: boolean,
  location: ParameterLocation,
): IPythonAnnotation {
  const { paramsModuleImport, paramsTypeName } = parts;
  const sent = parts.keywordArguments.filter((argument) => argument.location === location);
  if (sent.length === 0 || paramsModuleImport === null || paramsTypeName === null) {
    return { text: '', imports: [] };
  }
  const entries = sent.map(({ name }) => `${JSON.stringify(name)}: ${name}`).join(', ');
  const transformed = parts.upload === null ? `{${entries}}` : 'body';
  const paramsType =
    stream === null
      ? `${paramsModuleImport.name}.${paramsTypeName}`
      : `${paramsModuleImport.name}.${stream.streamingParamsTypeName} if ${stream.discriminator} else ${paramsModuleImport.name}.${stream.nonStreamingParamsTypeName}`;
  const transformName = isAwaited ? 'await async_maybe_transform' : 'maybe_transform';
  return {
    text: `${transformName}(${transformed}, ${paramsType})`,
    imports: [
      isAwaited ? pythonImports.asyncMaybeTransform : pythonImports.maybeTransform,
      paramsModuleImport,
    ],
  };
}

/**
 * Writes a method's body transform, then its query transform (`renderParamsTransform`), each over
 * the method's one params type.
 *
 * @remarks
 * A method that sends both query and body arguments has both: the body one is the call's `body=`,
 * the query one the last argument of its `make_request_options(...)`, each a dict of its own
 * location's arguments transformed by the same params type
 * (`H resources/workspaces/sessions/messages.py:229-243@9be4f05`). H shows the pair on paginated
 * calls only, which transform without awaiting; a call that is not paginated composes it with the
 * awaited form above (UNCONFIRMED).
 *
 * @param parts - the method.
 * @param stream - the stream a param switches on, or `null`.
 * @param isAwaited - whether the call is awaited: the async twin's, unless it is paginated.
 * @returns the body transform and the query transform, each empty when nothing travels there.
 */
export function renderParamsTransforms(
  parts: IResourceMethodParts,
  stream: IResourceStreamParts | null,
  isAwaited: boolean,
): [IPythonAnnotation, IPythonAnnotation] {
  return [
    renderParamsTransform(parts, stream, isAwaited, ParameterLocation.body),
    renderParamsTransform(parts, stream, isAwaited, ParameterLocation.query),
  ];
}
