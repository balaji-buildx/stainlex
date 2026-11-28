import type { IHeaderEntryModel, IMethodModel } from '@stainlex/sdk-model';

import { goOptionsMemberName } from './go-target.constant.js';
import type { IGoMethodResult } from '../interfaces/i-go-method-result.js';

/**
 * How a paged method reads its page (A:messagebatch.go:83-98@80df704): `var raw` first, the raw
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

/**
 * The line that merges a service's options into a call's (H:image.go:43@8dd4897). A method's own
 * `default_request_options` (F12 contract 2) go between the two, so they beat the client's and the
 * service's options and a call's own option beats them (ruling M2-Q45): its timeout as
 * `option.WithRequestTimeout`, which `requestconfig` sends as `X-Stainless-Timeout`
 * (H internal/requestconfig/requestconfig.go:164, 188-194@8dd4897), and its retries as
 * `option.WithMaxRetries`. No pinned Go SDK writes a configured method default, so where the line
 * puts them is UNCONFIRMED; both options are H's own, and the line adds no public shape.
 *
 * @param method - a written method.
 * @returns the line, tab-indented.
 */
export const toOptionsMergeLine = ({ requestDefaults }: IMethodModel): string => {
  const timeoutMs = requestDefaults?.timeoutMs ?? null;
  const maxRetries = requestDefaults?.maxRetries ?? null;
  const defaults = [
    ...(timeoutMs === null
      ? []
      : [`option.WithRequestTimeout(${String(timeoutMs)} * time.Millisecond)`]),
    ...(maxRetries === null ? [] : [`option.WithMaxRetries(${String(maxRetries)})`]),
  ];
  const merged = defaults.length === 0 ? '' : `[]option.RequestOption{${defaults.join(', ')}}, `;
  return `\topts = slices.Concat(r.${goOptionsMemberName}, ${merged}opts)`;
};

/** How a method's line that prepends options to the call's starts. */
const prependedOptionsHead = '\topts = append([]option.RequestOption{';

/**
 * A method's prelude lines with its resource's default headers (F10,
 * `resources.*.default_request_options.headers`) prepended as `option.WithHeader`, first, in the
 * method's own prepended-options line when it has one, else in a line of their own
 * (A:betafile.go:54, 79, 95@80df704; A:betamessagebatch.go:185@80df704). Prepended, they go before
 * the client's and the call's options, so a header a call sets wins. That A's header comes from a
 * resource's `default_request_options.headers` is UNCONFIRMED (task 463 evidence survey). Prepended
 * before `r.Options`, a header the client's options set would beat it, unlike D67's order; the client's
 * default headers are not written yet, so no SDK shows the difference.
 *
 * @param preludeLines - the method's prelude lines.
 * @param defaultHeaders - the resource's default headers, ancestors' first.
 * @returns the lines.
 */
export const prependResourceHeaders = (
  preludeLines: readonly string[],
  defaultHeaders: readonly IHeaderEntryModel[],
): string[] => {
  if (defaultHeaders.length === 0) {
    return [...preludeLines];
  }
  const headerOptions = defaultHeaders
    .map(
      ({ name, value }) => `option.WithHeader(${JSON.stringify(name)}, ${JSON.stringify(value)})`,
    )
    .join(', ');
  const [firstLine, ...otherLines] = preludeLines;
  if (firstLine?.startsWith(prependedOptionsHead) === true) {
    return [
      `${prependedOptionsHead}${headerOptions}, ${firstLine.slice(prependedOptionsHead.length)}`,
      ...otherLines,
    ];
  }
  return [`${prependedOptionsHead}${headerOptions}}, opts...)`, ...preludeLines];
};
