import { type IParameterModel, isParamsField, ParameterLocation } from '@stainlex/sdk-model';

/**
 * Keys the params fields of a method that would otherwise share a name (TS-3, F21).
 *
 * @remarks
 * Only a query field and a body field of one name are renamed. A name shared by two fields of one
 * location, by a path or header field, or by more than two fields is left as it is, so
 * `MethodShapeService` refuses it (`duplicateParamsField`, F21 phase 2): no source shows what
 * Stainless writes there (UNCONFIRMED, D38). A body sent whole is never renamed: it is the body
 * itself, not a field of it.
 */
export class ParamsFieldNamingService {
  /**
   * Keys a query field and a body field of one name `query_<name>` and `body_<name>`.
   *
   * The params type keys and the signature match Cloudflare's SDK (read at
   * `cloudflare-typescript@6dbe1fc4`: `OrganizationRevokeUsersParams` in
   * `zero-trust/organizations/organizations.ts` holds `query_devices` and `body_devices`, and
   * `QueryCreateParams` in `brand-protection/queries.ts` holds `query_scan` and `body_scan`). The
   * wire does not: Cloudflare sends the body field under its prefixed key, `body_devices`, which the
   * API would not read, so the request here sends it under its wire name, `devices`, and a query
   * field under its own, as Cloudflare does. That body wire key is a deliberate D38 deviation
   * (OD-66, UNCONFIRMED): stainlex never writes code that cannot work (P1).
   *
   * The prefix is the SDK name as it stands, not snake-cased: Cloudflare's names are snake_case
   * already, and how Stainless writes a camelCase one is UNCONFIRMED.
   *
   * @param parameters - a method's parameters, after the members excluded from TypeScript are
   *   omitted; positional ones are not params fields.
   * @param bodyParameterName - `IMethodModel.bodyParameterName`, the wire name of the body sent
   *   whole.
   * @returns the parameters, each clashing field renamed by `IParameterModel.name`.
   */
  renameClashingParamsFields(
    parameters: readonly IParameterModel[],
    bodyParameterName: string | null,
  ): IParameterModel[] {
    const fields = parameters.filter(isParamsField);
    const isClashing = (field: IParameterModel): boolean => {
      const sameName = fields.filter(({ name }) => name === field.name);
      const queryFields = sameName.filter(({ location }) => location === ParameterLocation.query);
      const bodyFields = sameName.filter(
        ({ location, wireName }) =>
          location === ParameterLocation.body && wireName !== bodyParameterName,
      );
      return sameName.length === 2 && queryFields.length === 1 && bodyFields.length === 1;
    };
    return parameters.map((parameter) =>
      isParamsField(parameter) && isClashing(parameter)
        ? { ...parameter, name: `${parameter.location}_${parameter.name}` }
        : parameter,
    );
  }
}
