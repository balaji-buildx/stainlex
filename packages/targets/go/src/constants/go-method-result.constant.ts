import type { IGoMethodResult } from '../interfaces/i-go-method-result.js';

/**
 * How a paged method reads its page (A:messagebatch.go:83-100@80df704): `var raw` first, the raw
 * response kept through `option.WithResponseInto`, and the page returned once it has its config.
 *
 * @param pageType - the page's Go type, for example `pagination.CursorPage[Account]`.
 * @returns the result.
 */
export const toPagedResult = (pageType: string): IGoMethodResult => ({
  methodNameSuffix: '',
  declarationLines: ['\tvar raw *http.Response'],
  signature: `(res *${pageType}, err error)`,
  errorReturn: 'return nil, err',
  destination: '&res',
  finalReturn: '\treturn res, nil',
  preludeLines: ['\topts = append([]option.RequestOption{option.WithResponseInto(&raw)}, opts...)'],
  isPaged: true,
});

/**
 * How a method with no response reads its result: only an error, with an `Accept` header of any
 * type prepended (H:image.go:58-80@8dd4897; L:authrulev2.go:106-116@008aeaf).
 */
export const noResponseResult: IGoMethodResult = {
  methodNameSuffix: '',
  declarationLines: [],
  signature: '(err error)',
  errorReturn: 'return err',
  destination: 'nil',
  finalReturn: '\treturn err',
  preludeLines: [
    '\topts = append([]option.RequestOption{option.WithHeader("Accept", "*/*")}, opts...)',
  ],
  isPaged: false,
};

/**
 * How a method reads a decoded response (L:card.go:64-73@008aeaf).
 *
 * @param resultType - the Go type `res` points at, for example `Card`.
 * @returns the result.
 */
export const toDecodedResult = (resultType: string): IGoMethodResult => ({
  methodNameSuffix: '',
  declarationLines: [],
  signature: `(res *${resultType}, err error)`,
  errorReturn: 'return nil, err',
  destination: '&res',
  finalReturn: '\treturn res, err',
  preludeLines: [],
  isPaged: false,
});
