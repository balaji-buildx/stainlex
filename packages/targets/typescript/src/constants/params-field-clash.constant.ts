import { type IParameterModel, isParamsField, ParameterLocation } from '@stainlex/sdk-model';

/**
 * Names the params fields of a query parameter and a body field that share one name, as Cloudflare's
 * SDK writes them (TS-3, read at `cloudflare-typescript@6dbe1fc4`, `OrganizationRevokeUsersParams`
 * in `zero-trust/organizations/organizations.ts` and `QueryCreateParams` in
 * `brand-protection/queries.ts`): each field is keyed by its location and its name,
 * `query_devices` and `body_devices`. The request still sends each under its wire name.
 *
 * @remarks
 * Only that pair is named. A name shared by two fields of one location, or by a path or header
 * field, or by more than two fields, is left as it is, so `MethodShapeService` refuses it
 * (`duplicateParamsField`, F21 phase 2): no source shows what Stainless writes there (UNCONFIRMED,
 * D38). A body sent whole is never named: it is the body itself, not a field of it. The prefix is
 * the SDK name as it stands, not snake-cased: Cloudflare's names are snake_case already, and how
 * Stainless writes a camelCase one is UNCONFIRMED.
 *
 * @param parameters - a method's parameters, after the members excluded from TypeScript are
 *   omitted; positional ones are not params fields.
 * @param bodyParameterName - `IMethodModel.bodyParameterName`, the wire name of the body sent whole.
 * @returns the parameters, each clashing field renamed by `IParameterModel.name`.
 */
export const nameClashingParamsFields = (
  parameters: readonly IParameterModel[],
  bodyParameterName: string | null,
): IParameterModel[] => {
  const fields = parameters.filter(isParamsField);
  const isClashing = (field: IParameterModel): boolean => {
    const sameName = fields.filter(({ name }) => name === field.name);
    const [first, second, ...rest] = sameName;
    return (
      second !== undefined &&
      rest.length === 0 &&
      new Set([first?.location, second.location]).size === 2 &&
      sameName.every(
        ({ location, wireName }) =>
          location === ParameterLocation.query ||
          (location === ParameterLocation.body && wireName !== bodyParameterName),
      )
    );
  };
  return parameters.map((parameter) =>
    isParamsField(parameter) && isClashing(parameter)
      ? { ...parameter, name: `${parameter.location}_${parameter.name}` }
      : parameter,
  );
};
