import { RuntimeAdmissionClause } from '../enums/runtime-admission-clause.enum.js';
import type { IRuntimeProvenanceEntry } from '../interfaces/i-runtime-provenance-entry.js';

/** H, hypeman-go v0.21.0: the v2 vintage reproduced (M5 design §3.0.2). */
const hypeman = '@8dd4897';
/** O, OneBusAway go-sdk v1.16.0: the v1 vintage reproduced, and H's for the common files. */
const oneBusAway = '@f279718';
/** A, anthropic-sdk-go v1.31.0: the second, older v2 SDK. */
const anthropic = '@80df704';
/** K, knock-go v1.5.0: the older v1 vintage. */
const knock = '@4b86a0d';

/**
 * The common runtime: the `runtime/common/` layer, written fresh to H and O, and the two common
 * files the writer builds per SDK (`aliases.go`, `internal/version.go`). A line range is the reference
 * file's; the shipped file is not a copy, and carries no provenance of its own.
 *
 * @remarks
 * Four files differ between H and O in surface lines only, and are written to H's v2 shape:
 * `requestconfig.go` (`URLQuery` returns an error in v2, H :118-122; v1 adds `UseDefaultParam`, O
 * :196-202), `apierror.go` (`respjson` in v2, `errorJSON` in v1, O :17-36), `requestoption.go`
 * (`any`, where O spells `interface{}`, O :171) and the root `aliases.go` the writer builds.
 * The v1 lines are task 453's.
 */
const commonEntries: readonly IRuntimeProvenanceEntry[] = [
  {
    path: 'aliases.go',
    citation: `H aliases.go:11-17${hypeman}; A aliases.go:11-17${anthropic} (O's v1 file holds only Error, O aliases.go:10${oneBusAway})`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'default_http_client.go',
    citation: `H default_http_client.go:1-30${hypeman}; O default_http_client.go:1-30${oneBusAway}`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'internal/apiform/form.go',
    citation: `H internal/apiform/form.go:1-5${hypeman}; O internal/apiform/form.go:1-5${oneBusAway}`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'internal/apierror/apierror.go',
    citation: `H internal/apierror/apierror.go:1-50${hypeman}; A internal/apierror/apierror.go:1-57${anthropic} (A adds RequestID, a hand edit)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'internal/requestconfig/requestconfig.go',
    citation: `H internal/requestconfig/requestconfig.go:1-642${hypeman} (retries :246-271, :273-326, :363-378, "window" :41); O internal/requestconfig/requestconfig.go:1-646${oneBusAway} (:250-275, :277-330, :367-382, :42); A internal/requestconfig/requestconfig.go:118-122${anthropic}`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'internal/version.go',
    citation: `H internal/version.go:1-5${hypeman}; O internal/version.go:1-5${oneBusAway} (the version number differs)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'internal/testutil/testutil.go',
    citation: `H internal/testutil/testutil.go:1-27${hypeman}; O internal/testutil/testutil.go:1-27${oneBusAway}`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'option/middleware.go',
    citation: `H option/middleware.go:1-80${hypeman}; O option/middleware.go:1-80${oneBusAway} (the header redaction is H and O, A's older vintage lacks it)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'option/requestoption.go',
    citation: `H option/requestoption.go:1-261${hypeman}; O option/requestoption.go:1-262${oneBusAway}`,
    clause: RuntimeAdmissionClause.a,
  },
];

/** v2 files identical in H and A (go-output-observed-v1-2, "Admitted by identity"). */
const v2IdenticalPaths: readonly string[] = [
  'field.go',
  'internal/apiform/richparam.go',
  'internal/apiform/tag.go',
  'internal/apijson/enum.go',
  'internal/apijson/field.go',
  'internal/apijson/port.go',
  'internal/apijson/subfield.go',
  'internal/apijson/tag.go',
  'internal/apijson/union.go',
  'internal/apiquery/query.go',
  'internal/apiquery/richparam.go',
  'internal/apiquery/tag.go',
  'internal/encoding/json/decode.go',
  'internal/encoding/json/fold.go',
  'internal/encoding/json/scanner.go',
  'internal/encoding/json/sentinel/null.go',
  'internal/encoding/json/shims/shims.go',
  'internal/encoding/json/tables.go',
  'internal/encoding/json/tags.go',
  'packages/param/null.go',
  'packages/param/option.go',
  'packages/param/param.go',
  'packages/respjson/respjson.go',
];

/** v2 files where H is A plus the `typ` field rename, a vintage change also seen K to O in v1. */
const v2RenamePaths: readonly string[] = [
  'internal/apiform/encoder.go',
  'internal/apijson/decoder.go',
  'internal/apijson/encoder.go',
  'internal/apiquery/encoder.go',
];

/** v2 files where H is A plus H's skip-compaction option, H's newer vintage (M5 design §3.0.2). */
const v2SkipCompactionPaths: readonly string[] = [
  'internal/encoding/json/encode.go',
  'internal/encoding/json/indent.go',
  'internal/encoding/json/opt.go',
  'internal/encoding/json/stream.go',
  'internal/encoding/json/time.go',
  'packages/param/encoder.go',
];

/** The v2 layer (`runtime/v2/`): still the walking skeleton's H files until tasks 446 and 447. */
const v2Entries: readonly IRuntimeProvenanceEntry[] = [
  {
    path: 'client.go',
    citation: `H client.go:106-142${hypeman}; A client.go:94-128${anthropic} (the client slot is written per SDK)`,
    clause: RuntimeAdmissionClause.a,
  },
  ...v2IdenticalPaths.map((path) => ({
    path,
    citation: `H ${path}${hypeman}; A ${path}${anthropic}`,
    clause: RuntimeAdmissionClause.a,
  })),
  {
    path: 'internal/apijson/registry.go',
    citation: `H internal/apijson/registry.go:1-51${hypeman}; A internal/apijson/registry.go:1-59${anthropic} (A's RegisterCustomDecoder is A's own, not shipped)`,
    clause: RuntimeAdmissionClause.a,
  },
  ...v2RenamePaths.map((path) => ({
    path,
    citation: `H ${path}${hypeman}; A ${path}${anthropic}; K ${path}${knock}; O ${path}${oneBusAway}`,
    clause: RuntimeAdmissionClause.b,
  })),
  ...v2SkipCompactionPaths.map((path) => ({
    path,
    citation: `H ${path}${hypeman}; A ${path}${anthropic} (H adds WithSkipCompaction)`,
    clause: RuntimeAdmissionClause.b,
  })),
  {
    path: 'internal/encoding/json/LICENSE',
    citation:
      'Go 1.27.3 LICENSE, copied from the local install, while the fork is Go 1.24.0 source (task 447, M5 design decision 11)',
    clause: RuntimeAdmissionClause.contract,
  },
];

/**
 * The Go runtime provenance manifest (review focus 5): one entry per runtime file the Go writer
 * ships, with its citation and the clause that admits it, `aliases.go` and `internal/version.go`
 * included (`GoClientFileService` builds those per SDK). `runtime-provenance.spec.ts` fails when a
 * shipped runtime file has no entry, or an entry names a file that is not shipped.
 */
export const goRuntimeProvenance: readonly IRuntimeProvenanceEntry[] = [
  ...commonEntries,
  ...v2Entries,
];
