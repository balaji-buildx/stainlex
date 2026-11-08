import { isDeepStrictEqual } from 'node:util';

import type { JsonValue } from '@stainlex/config';

import { hashByteCycle } from '../constants/byte-cycle.constant.js';
import { partMatcherFields } from '../constants/part-matcher-fields.constant.js';
import type { IExpectedBody } from '../interfaces/i-expected-body.js';
import type { IExpectedBytes } from '../interfaces/i-expected-bytes.js';
import type { IExpectedPart } from '../interfaces/i-expected-part.js';
import type { IRecordedPart } from '../interfaces/i-recorded-part.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { ValueMatcherService } from './value-matcher.service.js';

/**
 * Compares one recorded request's body with its expected body, for the
 * {@link RequestLogComparisonService} (unconfirmed name).
 *
 * @remarks
 * Each failure is one sentence starting with the subject it is given, such as
 * `request 0 body part 1 name: expected 'file', got 'purpose'`.
 */
export class RequestBodyComparisonService {
  /**
   * @param valueMatcherService - evaluates a part's `filename` and `contentType` matchers.
   */
  constructor(private readonly valueMatcherService: ValueMatcherService) {}

  /**
   * A body: deep-equal JSON with key order ignored, exact text, zero bytes, the byte cycle by size and
   * hash, or multipart parts one for one.
   */
  compareBody(subject: string, expected: IExpectedBody, request: IRecordedRequest): string[] {
    const { body } = request;
    if (expected.json !== undefined) {
      return isDeepStrictEqual(this.parseJson(body), expected.json)
        ? []
        : [`${subject}: expected JSON ${JSON.stringify(expected.json)}, got '${body}'`];
    }
    if (expected.text !== undefined) {
      return this.compareText(subject, expected.text, body);
    }
    if (expected.bytes !== undefined) {
      return this.compareBytes(
        `${subject} bytes`,
        expected.bytes,
        request.bodySize,
        request.bodySha256,
      );
    }
    if (expected.multipart !== undefined) {
      return this.compareParts(subject, expected.multipart, request.parts);
    }
    return body === '' ? [] : [`${subject}: expected an empty body, got '${body}'`];
  }

  /**
   * Multipart parts one for one, in order: the count, then each pair as far as both lists reach, as
   * requests are compared.
   */
  private compareParts(
    subject: string,
    expected: readonly IExpectedPart[],
    recorded: readonly IRecordedPart[] | null,
  ): string[] {
    if (recorded === null) {
      return [`${subject}: expected a multipart body, got none`];
    }
    const failures =
      expected.length === recorded.length
        ? []
        : [`${subject}: expected ${expected.length} multipart parts, got ${recorded.length}`];
    return [
      ...failures,
      ...expected.flatMap((part, index) => {
        const recordedPart = recorded[index];
        return recordedPart === undefined
          ? []
          : this.comparePart(`${subject} part ${index}`, part, recordedPart);
      }),
    ];
  }

  /** One part: the exact name, the file name and content type matchers, the text and the bytes. */
  private comparePart(subject: string, expected: IExpectedPart, recorded: IRecordedPart): string[] {
    const failures = [
      ...this.compareText(`${subject} name`, expected.name, recorded.name),
      ...this.comparePartMatchers(subject, expected, recorded),
    ];
    if (expected.text !== undefined) {
      failures.push(
        ...(recorded.text === null
          ? [`${subject} text: expected '${expected.text}', got a file part`]
          : this.compareText(`${subject} text`, expected.text, recorded.text)),
      );
    }
    if (expected.bytes !== undefined) {
      failures.push(
        ...this.compareBytes(`${subject} bytes`, expected.bytes, recorded.size, recorded.sha256),
      );
    }
    return failures;
  }

  /** A part's `filename` and `contentType` matchers; a `null` field reads as no value, so `absent` holds. */
  private comparePartMatchers(
    subject: string,
    expected: IExpectedPart,
    recorded: IRecordedPart,
  ): string[] {
    return partMatcherFields.flatMap((field) => {
      const matcher = expected[field];
      const value = recorded[field];
      const mismatch =
        matcher === undefined
          ? null
          : this.valueMatcherService.describeMismatch(matcher, value === null ? [] : [value], []);
      return mismatch === null ? [] : [`${subject} ${field}: ${mismatch}`];
    });
  }

  /** Bytes against the byte cycle: the size first, then, at the same size, the hash. */
  private compareBytes(
    subject: string,
    expected: IExpectedBytes,
    size: number,
    sha256: string,
  ): string[] {
    const { byteCycleSize } = expected;
    if (size !== byteCycleSize) {
      return [`${subject}: expected ${byteCycleSize} bytes, got ${size}`];
    }
    const expectedSha256 = hashByteCycle(byteCycleSize);
    return sha256 === expectedSha256
      ? []
      : [`${subject}: expected the byte cycle's sha256 ${expectedSha256}, got ${sha256}`];
  }

  /** Parses a recorded body; `undefined`, which no expected JSON equals, when it is not JSON. */
  private parseJson(body: string): JsonValue | undefined {
    try {
      // The `any` from `JSON.parse` is narrowed by construction: it only ever yields JSON values.
      return JSON.parse(body) as JsonValue;
    } catch {
      return undefined;
    }
  }

  /** An exact text field. */
  private compareText(subject: string, expected: string, recorded: string): string[] {
    return expected === recorded ? [] : [`${subject}: expected '${expected}', got '${recorded}'`];
  }
}
