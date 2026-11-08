import type { IClientOptionConfig } from '@stainlex/config';

import { OptionTransportLocation } from '../enums/option-transport-location.enum.js';

/**
 * The option keys that each send the option's value somewhere on every request (F10 contract 6).
 * Unconfirmed name.
 */
export type OptionTransportKey = keyof Pick<
  IClientOptionConfig,
  'send_in_header' | 'send_as_query_param' | 'send_as_body_param' | 'send_as_path_param'
>;

/** Where each transport key sends the option's value. Unconfirmed name. */
export const optionTransportLocationByKey: Readonly<
  Record<OptionTransportKey, OptionTransportLocation>
> = {
  send_in_header: OptionTransportLocation.header,
  send_as_query_param: OptionTransportLocation.query,
  send_as_body_param: OptionTransportLocation.body,
  send_as_path_param: OptionTransportLocation.path,
};

/**
 * Whether an option key is one of the transport keys. Unconfirmed name.
 *
 * @param key - a key of one `client_settings.opts.<name>` entry.
 * @returns whether it sends the option's value on every request.
 */
export const isOptionTransportKey = (key: string): key is OptionTransportKey =>
  Object.hasOwn(optionTransportLocationByKey, key);
