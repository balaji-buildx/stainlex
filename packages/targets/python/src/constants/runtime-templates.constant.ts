import { type IMethodModel, StreamFormat } from '@stainlex/sdk-model';
import type { IWrittenResource } from '@stainlex/writer-kit';

import { pythonTarget } from './python-target.constant.js';

/**
 * The runtime templates that carry the generated-file banner, as `_exceptions.py` and `_resource.py`
 * do in I and O (`I _exceptions.py:1@12b6674`, `O _resource.py:1@b90fe1f`). Every other template is
 * bannerless runtime core, as `_response.py` and `_streaming.py` are in both.
 */
export const banneredTemplateNames: ReadonlySet<string> = new Set([
  '_exceptions.py',
  '_resource.py',
]);

/**
 * Whether the Python SDK reads a method's response as JSON Lines: it streams as `jsonl` and its
 * `skip` does not leave Python out.
 *
 * @param method - a written method.
 * @returns `true` for a JSON Lines method.
 */
export const isJsonLinesMethod = ({ streaming }: IMethodModel): boolean =>
  streaming !== null &&
  streaming.format === StreamFormat.jsonl &&
  !streaming.excludedTargets.includes(pythonTarget);

/**
 * Whether any written resource has a JSON Lines method, which is what ships `_decoders/jsonl.py`
 * (`A resources/beta/messages/batches.py:363,413@40155da`, admitted by clause (c)).
 *
 * @param resources - the written resources.
 * @returns `true` when one of their methods is read as JSON Lines.
 */
export const hasJsonLinesMethod = (resources: readonly IWrittenResource[]): boolean =>
  resources.some(({ resource }) => resource.methods.some(isJsonLinesMethod));
