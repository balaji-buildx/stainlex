import { describe, expect, it } from 'vitest';

import {
  noResponseResult,
  prependResourceHeaders,
  toPagedResult,
} from './go-method-result.constant.js';

/** One resource default header, as A's beta resources send it. */
const betaHeader = [{ name: 'anthropic-beta', value: 'files-api-2025-04-14' }];

describe('prependResourceHeaders (F10 resource headers, M5 task 463)', () => {
  it('leaves the prelude unchanged when the resource sets no header', () => {
    expect(prependResourceHeaders(toPagedResult('pagination.Page[File]').preludeLines, [])).toEqual(
      toPagedResult('pagination.Page[File]').preludeLines,
    );
  });

  it("joins the method's own prepended options, first, as A:betafile.go:54 does", () => {
    expect(
      prependResourceHeaders(toPagedResult('pagination.Page[File]').preludeLines, betaHeader),
    ).toEqual([
      '\topts = append([]option.RequestOption{option.WithHeader("anthropic-beta", "files-api-2025-04-14"), option.WithResponseInto(&raw)}, opts...)',
    ]);
    expect(prependResourceHeaders(noResponseResult.preludeLines, betaHeader)).toEqual([
      '\topts = append([]option.RequestOption{option.WithHeader("anthropic-beta", "files-api-2025-04-14"), option.WithHeader("Accept", "*/*")}, opts...)',
    ]);
  });

  it('writes a line of its own for a method that prepends nothing, as A:betafile.go:79 does', () => {
    expect(prependResourceHeaders([], betaHeader)).toEqual([
      '\topts = append([]option.RequestOption{option.WithHeader("anthropic-beta", "files-api-2025-04-14")}, opts...)',
    ]);
  });
});
