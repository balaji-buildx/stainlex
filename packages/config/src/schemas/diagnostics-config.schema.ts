import type { SchemaObject } from 'ajv';

import {
  choice,
  either,
  group,
  languageNames,
  mapOf,
  text,
} from '../constants/schema-fragments.constant.js';

/**
 * `diagnostics`: suppression of individual diagnostic codes (F4).
 *
 * @remarks
 * Each code maps to `true` (suppressed everywhere) or to a list of places. A place is a plain
 * string or an object naming a `location`, a `target` and a `reason`. `anyOf` separates the `true`
 * form from the list form, because a union `type` cannot say "this boolean is only ever true".
 */
export const diagnosticsSchema: SchemaObject = group('Suppression of individual diagnostics.', {
  ignored: mapOf(
    {
      anyOf: [
        { const: true },
        {
          type: 'array',
          items: either(['string', 'object'], 'A reason, or a place with its reason.', {
            properties: {
              location: text('Suppresses the code only at this spec or config location.'),
              target: choice(languageNames, 'Suppresses the code only for this target.'),
              reason: text('Why the code is suppressed.'),
            },
          }),
        },
      ],
      description: 'true suppresses the code everywhere; a list suppresses it at those places.',
    },
    'The suppressed diagnostic codes, such as Model/NotFound.',
  ),
});
