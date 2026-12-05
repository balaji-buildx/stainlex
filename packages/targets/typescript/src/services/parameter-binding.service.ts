import { type ICasingModel, type IParameterModel, ParameterLocation } from '@stainlex/sdk-model';

import type { IRequestEntryContext } from '../interfaces/i-request-entry-context.js';
import type { OptionTransportService } from './option-transport.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Names the locals that hold a request's parameters and writes the destructuring bindings that
 * declare them, for `RequestEntryService`.
 *
 * @remarks
 * A local is the parameter's SDK name, camelCased, so a field keyed `query_devices` (a query field
 * beside a body field of the same name, TS-3) is the local `queryDevices`.
 */
export class ParameterBindingService {
  /**
   * @param typeScriptNamingService - cases the locals and writes the property keys.
   * @param optionTransportService - writes the option a path field falls back to.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly optionTransportService: OptionTransportService,
  ) {}

  /**
   * Names the local that holds a parameter: its SDK name, camelCased.
   *
   * @param parameter - the parameter.
   * @param casing - the SDK model's casing.
   * @returns the local's name.
   */
  toLocal(parameter: IParameterModel, casing: ICasingModel): string {
    return this.typeScriptNamingService.toParameterName(parameter.name, casing);
  }

  /**
   * Writes the destructuring bindings of the fields that travel in one place: the params field's
   * key, renamed to the camelCased local when the two differ (`account_id: accountID`).
   *
   * @param fields - the fields bound to locals.
   * @param location - the place whose fields are bound.
   * @param casing - the SDK model's casing.
   * @returns one binding per field at that place, in the order given.
   */
  renderBindings(
    fields: readonly IParameterModel[],
    location: ParameterLocation,
    casing: ICasingModel,
  ): string[] {
    return fields
      .filter((parameter) => parameter.location === location)
      .map((parameter) => {
        const key = this.typeScriptNamingService.toPropertyKey(parameter.name);
        const local = this.toLocal(parameter, casing);
        return key === local ? key : `${key}: ${local}`;
      });
  }

  /**
   * Writes the destructuring bindings of the path fields, each defaulting to the option that fills
   * it, if any: `account_id: accountID = this._client.accountID ?? undefined`.
   *
   * @param fields - the fields bound to locals.
   * @param context - the casing and the client whose options a path field falls back to.
   * @returns one binding per path field.
   */
  renderPathBindings(fields: readonly IParameterModel[], context: IRequestEntryContext): string[] {
    return fields
      .filter(({ location }) => location === ParameterLocation.path)
      .map((field) => {
        const [binding = ''] = this.renderBindings([field], ParameterLocation.path, context.casing);
        const fallback = this.optionTransportService.renderPathFallback(field, context);
        return fallback === null ? binding : `${binding} = ${fallback}`;
      });
  }
}
