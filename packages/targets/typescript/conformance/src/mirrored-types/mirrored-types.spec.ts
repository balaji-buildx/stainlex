import type { JsonValue as SourceJsonValue } from '@stainlex/config';
import type {
  ErrorKind as SourceErrorKind,
  IDriverCallOutcome as SourceDriverCallOutcome,
  IDriverError as SourceDriverError,
  IDriverFileArgument as SourceDriverFileArgument,
  IDriverFileArgumentValue as SourceDriverFileArgumentValue,
  IDriverInput as SourceDriverInput,
  IDriverReport as SourceDriverReport,
  IDriverResponse as SourceDriverResponse,
  IScenarioCall as SourceScenarioCall,
  IWebSocketStep as SourceWebSocketStep,
} from '@stainlex/conformance';
import type {
  IConformanceMethodName as SourceConformanceMethodName,
  IConformanceNameMap as SourceConformanceNameMap,
  IConformanceNamePair as SourceConformanceNamePair,
} from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import type { ErrorKind } from '../error-kind';
import type { IConformanceMethodName } from '../interfaces/i-conformance-method-name';
import type { IConformanceNameMap } from '../interfaces/i-conformance-name-map';
import type { IConformanceNamePair } from '../interfaces/i-conformance-name-pair';
import type { IDriverCallOutcome } from '../interfaces/i-driver-call-outcome';
import type { IDriverError } from '../interfaces/i-driver-error';
import type {
  IDriverFileArgument,
  IDriverFileArgumentValue,
} from '../interfaces/i-driver-file-argument';
import type { IDriverInput } from '../interfaces/i-driver-input';
import type { IDriverReport } from '../interfaces/i-driver-report';
import type { IDriverResponse } from '../interfaces/i-driver-response';
import type { JsonValue } from '../interfaces/i-json-value';
import type { IScenarioCall } from '../interfaces/i-scenario-call';
import type { IWebSocketStep } from '../interfaces/i-web-socket-step';

/*
 * The drift check for the template's mirrored types.
 *
 * The template cannot import `@stainlex/*` (the placement rule for `conformance/`), so it keeps copies
 * of the shapes it shares with writer-kit, config and the conformance harness. This spec compares each
 * copy with its source, in the direction the data flows, and `tsc -p conformance/tsconfig.json` (part
 * of `pnpm typecheck`) fails when one drifts. The runtime assertion only keeps the spec a test.
 *
 * - Exact equality: the name-map trio (writer-kit writes it, the template reads it), `JsonValue`,
 *   `IDriverResponse`, and `IDriverError` and `IDriverCallOutcome`. The last two carry `ErrorKind`,
 *   so they are compared with each kind replaced by its value, because two enums are never assignable.
 * - Template to source: `IDriverReport`, which the template writes and the harness reads.
 * - Source to template: `IScenarioCall`, `IDriverInput`, `IDriverFileArgument` and its `{ $file }`
 *   wrapper `IDriverFileArgumentValue`, and `IWebSocketStep`, which the harness writes and the
 *   template reads. `CallMode` is
 *   assignable to the template's `mode: string`, and `FileSource` to its `source: string`.
 *   `IScenarioCall`, `IDriverFileArgument` and `IWebSocketStep` also have the same keys as their
 *   sources, so a key the template lacks (an optional one, which assignability allows) fails.
 */

/** `true` exactly when `A` and `B` are the same type (the generic-function identity idiom). */
type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** `true` exactly when `A` is assignable to `B`. */
type IsAssignable<A, B> = [A] extends [B] ? true : false;

/** A type with every `ErrorKind` member, of either declaration, replaced by its string value. */
type WithKindValues<T> = T extends ErrorKind | SourceErrorKind
  ? `${T}`
  : T extends ReadonlyArray<infer E>
    ? Array<WithKindValues<E>>
    : T extends object
      ? { [K in keyof T]: WithKindValues<T[K]> }
      : T;

/** Each entry type-checks only as `true`: one per mirrored type. */
type MirrorChecks = [
  Equals<IConformanceNamePair, SourceConformanceNamePair>,
  Equals<IConformanceMethodName, SourceConformanceMethodName>,
  Equals<IConformanceNameMap, SourceConformanceNameMap>,
  Equals<JsonValue, SourceJsonValue>,
  Equals<`${ErrorKind}`, `${SourceErrorKind}`>,
  Equals<WithKindValues<IDriverError>, WithKindValues<SourceDriverError>>,
  Equals<IDriverResponse, SourceDriverResponse>,
  Equals<WithKindValues<IDriverCallOutcome>, WithKindValues<SourceDriverCallOutcome>>,
  IsAssignable<WithKindValues<IDriverReport>, WithKindValues<SourceDriverReport>>,
  IsAssignable<SourceScenarioCall, IScenarioCall>,
  Equals<keyof IScenarioCall, keyof SourceScenarioCall>,
  IsAssignable<SourceDriverInput, IDriverInput>,
  IsAssignable<SourceDriverFileArgument, IDriverFileArgument>,
  Equals<keyof IDriverFileArgument, keyof SourceDriverFileArgument>,
  IsAssignable<SourceDriverFileArgumentValue, IDriverFileArgumentValue>,
  IsAssignable<SourceWebSocketStep, IWebSocketStep>,
  Equals<keyof IWebSocketStep, keyof SourceWebSocketStep>,
];

const mirrorChecks: MirrorChecks = [
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
];

describe('the mirrored types', () => {
  it('match their sources, as tsc -p conformance/tsconfig.json checks', () => {
    expect(mirrorChecks.every(Boolean)).toBe(true);
  });
});
