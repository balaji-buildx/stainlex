import { ParameterLocation } from '@stainlex/sdk-model';

import type { IPythonField } from '../interfaces/i-python-field.js';

/**
 * Orders what a request sends, the required first, then the optional, each group by Python name in
 * code-point order: the keyword arguments of a method (and so its `body=`/`query=` dict, its
 * docstring's `Args:` and its `@required_args`) and the fields of a params `TypedDict`, nested
 * classes too.
 *
 * @remarks
 * Observed in three pinned SDKs against specs that list the fields otherwise:
 * - lumaai, whose spec's md5 matches its `.stats.yml` `openapi_spec_hash` (`0d7c51a7…`): the spec's
 *   `GenerationRequest` lists `generation_type, prompt, aspect_ratio, loop, keyframes, callback_url,
 *   model, resolution, duration, concepts`, and `L resources/generations/generations.py:92-102,144-153`
 *   and `L types/generation_create_params.py:22-53@6360134` write `model`, then the rest
 *   alphabetically;
 * - O's query parameters, `tripId, serviceDate, vehicleId, stopSequence, time` in its spec, are
 *   written `service_date, trip_id, stop_sequence, time, vehicle_id`
 *   (`O resources/arrival_and_departure.py:52-56,88-92@b90fe1f`);
 * - A writes `max_tokens, messages, model`, then its optional parameters alphabetically
 *   (`A resources/messages/messages.py:103-123`, `A types/tool_param.py:34-82@40155da`).
 *
 * I keeps spec order instead (`I resources/rerankings.py:50-56@12b6674`, hash-matched spec), and its
 * config alone sets `settings.sort_schema_properties: false`
 * (`test/fixtures/config/real/isaacus-dev-openapi/stainless.yml:108`). That key is no documented
 * Stainless key (`Config/UndocumentedKey`) and its effect is UNCONFIRMED, so it is not read: this
 * order is the default every other pin shows. Whether the sort key is the Python or the wire name is
 * UNCONFIRMED: no pinned name orders differently under the two.
 *
 * When the fields hold both query and body params, each group puts its body fields after the others:
 * H writes `page, reverse, size` (query) before `filters` (body) in the signature, the transforms and
 * the params class (`H resources/workspaces/sessions/messages.py:185-194,229-243`,
 * `H types/workspaces/sessions/message_list_params.py:11-23@9be4f05`), where one sorted list would put
 * `filters` first. H shows only optional query and body fields beside a required keyword path
 * parameter, so where a required body field goes against a required query field is UNCONFIRMED: the
 * split is applied within each group.
 *
 * @param fields - the arguments or fields, in spec order.
 * @returns them, ordered.
 */
export function orderRequestFields<
  T extends Pick<IPythonField, 'name' | 'isRequired' | 'location'>,
>(fields: readonly T[]): T[] {
  const byName = (left: T, right: T): number => {
    if (left.name === right.name) {
      return 0;
    }
    return left.name < right.name ? -1 : 1;
  };
  const isBody = ({ location }: T): boolean => location === ParameterLocation.body;
  const isSplit =
    fields.some(isBody) && fields.some(({ location }) => location === ParameterLocation.query);
  const orderGroup = (group: readonly T[]): T[] =>
    isSplit
      ? [
          ...group.filter((field) => !isBody(field)).sort(byName),
          ...group.filter(isBody).sort(byName),
        ]
      : [...group].sort(byName);
  return [
    ...orderGroup(fields.filter(({ isRequired }) => isRequired)),
    ...orderGroup(fields.filter(({ isRequired }) => !isRequired)),
  ];
}
