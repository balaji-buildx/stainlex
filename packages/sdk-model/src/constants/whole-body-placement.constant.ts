import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { RequestEncoding } from '../enums/request-encoding.enum.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import { isParamsField } from './parameter-presence.constant.js';

/**
 * Places a JSON body sent whole: it moves from its positional argument into the params object, as
 * the last params field, when the params object already holds a path or header field. That is the
 * form Cloudflare's SDK writes (CF-M2c 1, `typescript-output-observed.md`, read at
 * `cloudflare-typescript@6dbe1fc4`: `ExcludeUpdateParams` in
 * `zero-trust/devices/policies/custom/excludes.ts` holds `account_id`, then `body`).
 *
 * @remarks
 * Every rule that reads `isPositionalArgument` or `isParamsField` (the TypeScript signature, the
 * params type, the generated tests, the README example and the conformance driver) then sees the
 * body as a params field, so they cannot disagree.
 *
 * Not moved, each UNCONFIRMED because no Stainless SDK was read writing it:
 * - a body beside query fields only, which stays the argument before them (ruling T40-c);
 * - a body that `positional_params` names, which the config asks to keep positional;
 * - a binary, `text/*`, multipart or form-urlencoded body, whose positional form the upload and
 *   form writers read (F15).
 * A header field beside the body moves it as a path field does (UNCONFIRMED: CF-M2c 1 shows a path
 * field only); both are fields the TypeScript writer destructures from `params`.
 *
 * @param parameters - the method's parameters, positional ones first (`applyPositionalNames`).
 * @param bodyParameterName - the name of the body sent whole, or `null` when the body has fields or
 *   there is none.
 * @param encoding - how the request body is encoded, or `null` when there is none.
 * @param listedNames - the method's `positional_params`, or `undefined` when it lists none.
 * @returns the parameters, the body last and no longer positional when it moves; else as given.
 */
export const placeWholeBody = (
  parameters: readonly IParameterModel[],
  bodyParameterName: string | null,
  encoding: RequestEncoding | null,
  listedNames: readonly string[] | undefined,
): IParameterModel[] => {
  const wholeBody = parameters.find(
    ({ isPositional, location, wireName }) =>
      isPositional && location === ParameterLocation.body && wireName === bodyParameterName,
  );
  const hasDestructuredField = parameters.some(
    (parameter) =>
      isParamsField(parameter) &&
      (parameter.location === ParameterLocation.path ||
        parameter.location === ParameterLocation.header),
  );
  const isMoved =
    wholeBody !== undefined &&
    encoding === RequestEncoding.json &&
    hasDestructuredField &&
    !(listedNames ?? []).includes(wholeBody.wireName);
  if (!isMoved) {
    return [...parameters];
  }
  return [
    ...parameters.filter((parameter) => parameter !== wholeBody),
    { ...wholeBody, isPositional: false },
  ];
};
