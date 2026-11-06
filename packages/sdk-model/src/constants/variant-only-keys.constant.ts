import type { IMethodConfig } from '@stainlex/config';

import { webhookUnwrapMethodType, webSocketMethodType } from './method-type.constant.js';

/**
 * The keys only one method variant applies, by method type, from the config reference's
 * "WebSocket method" and "Webhook unwrap method" tables (F14, F17).
 *
 * @remarks
 * Set on a method of any other variant, each can never apply (`Config/KeyNotApplicable`, D49).
 * The `http` keys are not listed: each variant reports those itself, because they differ by variant
 * (an alias's `positional_params` is not honoured yet; a websocket method's can never apply). A
 * variant listed here also honours `documentationKeys` (MB-13).
 */
export const variantOnlyKeys: Readonly<Record<string, ReadonlyArray<keyof IMethodConfig>>> = {
  [webSocketMethodType]: [
    'path',
    'client_event_schema_uri',
    'server_event_schema_uri',
    'query_params_schema_uri',
  ],
  [webhookUnwrapMethodType]: ['event_types', 'webhook_key_opt', 'discriminator'],
};

/**
 * The keys that document a `websocket` or `webhook_unwrap` method (MB-13), not yet honoured on an
 * `http` or `alias` method (`Config/NotYetHonoured`).
 */
export const documentationKeys: ReadonlyArray<keyof IMethodConfig> = ['description', 'summary'];
