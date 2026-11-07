import type { OptionTransportLocation } from '../enums/option-transport-location.enum.js';

/**
 * Where a client option's resolved value is sent on every request, and under which name (F10 target
 * contract 6).
 */
export interface IOptionTransportModel {
  /** Where the value travels. */
  location: OptionTransportLocation;
  /** The header, query parameter, body property or path parameter name, exactly as the config writes it. */
  name: string;
}
