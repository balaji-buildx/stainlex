import { type IRuntimeProvenanceEntry, RuntimeAdmissionClause } from '@stainlex/writer-kit';

/** O, OneBusAway python-sdk v1.31.0: the vintage reproduced (M5 design §3.0.2). */
const oneBusAway = '@b90fe1f';
/** A, anthropic-sdk-python v0.90.0: an older, heavily customised SDK. */
const anthropic = '@40155da';
/** I, isaacus-python v0.16.0: the stock SDK closest to O's vintage. */
const isaacus = '@12b6674';

/**
 * The evidence for every runtime file the Python writer ships, keyed by its path in the package
 * folder (review focus 5): the bannerless runtime core (`runtime/src/`) and the two bannered
 * templates (`runtime/templates/`), which are admitted the way Go admits its bannered, writer-built
 * `aliases.go`.
 * Each file is written fresh from the behaviour these lines show; none is a copy, and none carries
 * this evidence itself (ON-53). The counts below are changed lines (removed plus added) after the
 * package and environment-prefix names are normalised.
 *
 * @remarks
 * - Clause (a) holds file by file on the pair named first. The other differences are recorded
 *   in the citation:
 *   - `ArrayFormat` and `NestedFormat` moved from `_qs.py` (A and I) to `_types.py` (O). This is
 *     O's vintage, and O is reproduced.
 *   - Lines only A has (`model_parse_json`, `assert_overloads_in_sync`, `deepcopy_minimal`,
 *     `_legacy_response`) are A's own, so they are left out.
 *   - O's `extract_files(array_format=...)`, and its dropping of `deepcopy_minimal`, are seen in
 *     O alone. Both are private (`_utils`), so they are written to O's shape.
 * - `deepcopy_with_paths` in `_files.py` is O-only (`contract` in design §3.0.2). It is written to
 *   O's shape and wired to no option. The rest of `_files.py` is (a), on A and I.
 * - Two names vary per SDK and are filled in by `RuntimeFilesService`:
 *   - The package name, which `_logs.py` and `_resources_proxy.py` use.
 *   - The `<prefix>_LOG` variable, which `_logs.py` reads. It is `ANTHROPIC_LOG`, `ISAACUS_LOG` and
 *     `ONEBUSAWAY_SDK_LOG`, so it follows the environment variable prefix in all three.
 * - `_base_client.py` is task 406's: everything I and O share but the stream, raw-response,
 *   cast-override and response-class paths, which need `_response.py` and `_streaming.py` (task
 *   407). Until then a response is parsed by `_parse_response`. `_models.py` holds task 325's
 *   `BaseModel` slice plus the request options the base client needs; task 407 rewrites it.
 * - The templates `_exceptions.py` and `_resource.py` carry the banner, as in I and O. They are
 *   task 325's slices: the error classes and their messages. `_resource.py` is whole since task 410:
 *   `SyncAPIResource` and `AsyncAPIResource` bind the client's five verbs and `get_api_list`. Its
 *   async client, `Async<Client>`, is named only for type checking until task 411 writes it.
 */
export const pythonRuntimeProvenance: readonly IRuntimeProvenanceEntry[] = [
  {
    path: '_base_client.py',
    citation: `I _base_client.py:1-2127${isaacus}; O _base_client.py:1-2131${oneBusAway} (4 lines: O alone keeps a query written into the call's URL, :543-546. Retries :717-808, headers :435-459, platform headers :2058-2067, default HTTP clients :814-843,1373-1424. The stream, raw-response, cast-override and response-class paths :474-475,615-657,1099-1151,1683-1735 wait for task 407)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_compat.py',
    citation: `O _compat.py:1-226${oneBusAway}; A _compat.py:1-232${anthropic} (6 lines: A's own model_parse_json); I _compat.py:1-219${isaacus} (11 lines: the by_alias pass-through is newer)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_exceptions.py',
    citation: `O _exceptions.py:1-108${oneBusAway} (Connection error. :70, Request timed out. :76); I _exceptions.py:1-108${isaacus} (identical once the client name is normalised)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_files.py',
    citation: `O _files.py:1-125${oneBusAway}; A _files.py:1-123${anthropic}; I _files.py:1-123${isaacus} (the body agrees, O fixes the f-string at :102); O _files.py:128-173${oneBusAway} (deepcopy_with_paths, O only, written to the contract)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_models.py',
    citation: `I _models.py:97-110,748-756,794-872${isaacus}; O _models.py:107-120,828-836,874-952${oneBusAway} (BaseModel and construct from task 325. GenericModel, FinalRequestOptionsInput and FinalRequestOptions identical in I and O, less the raw-response header strip, which waits for task 407)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_qs.py',
    citation: `O _qs.py:1-149${oneBusAway} (class defaults repeat and brackets :26-27, indices :99-103); A _qs.py:1-153${anthropic} (identical but for where ArrayFormat is declared, indices :103-107); I _qs.py:1-150${isaacus} (indices raises NotImplementedError :103-104, the older vintage)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_resource.py',
    citation: `O _resource.py:1-43${oneBusAway} (SyncAPIResource :14-28 with _get_api_list :24, AsyncAPIResource :30-43 with _get_api_list :40); I _resource.py:1-43${isaacus} (identical once the client name is normalised)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_types.py',
    citation: `O _types.py:1-273${oneBusAway} (NotGiven :130-160, Omit :163-184, RequestOptions :119-126, ArrayFormat :50-51); I _types.py:1-270${isaacus} (3 lines: ArrayFormat lives in its _qs.py); A _types.py:1-272${anthropic} (A adds HttpxBinaryResponseContent)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/__init__.py',
    citation: `O _utils/__init__.py:1-64${oneBusAway}; A _utils/__init__.py:1-66${anthropic} (A adds deepcopy_minimal and assert_overloads_in_sync); I _utils/__init__.py:1-64${isaacus} (I lacks path_template)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_compat.py',
    citation: `O _utils/_compat.py:1-45${oneBusAway}; A _utils/_compat.py:1-45${anthropic} (identical); I _utils/_compat.py:1-45${isaacus} (one type-ignore comment)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_datetime_parse.py',
    citation: `O _utils/_datetime_parse.py:1-136${oneBusAway}; A _utils/_datetime_parse.py:1-136${anthropic}; I _utils/_datetime_parse.py:1-136${isaacus} (identical in all three)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_json.py',
    citation: `O _utils/_json.py:1-35${oneBusAway}; A _utils/_json.py:1-35${anthropic}; I _utils/_json.py:1-35${isaacus} (identical in all three)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_logs.py',
    citation: `O _utils/_logs.py:1-25${oneBusAway} (ONEBUSAWAY_SDK_LOG :17); A _utils/_logs.py:1-25${anthropic} (ANTHROPIC_LOG); I _utils/_logs.py:1-25${isaacus} (ISAACUS_LOG, identical once the prefix is normalised)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_path.py',
    citation: `O _utils/_path.py:1-127${oneBusAway} (path_template :78); A _utils/_path.py:1-127${anthropic} (identical, I has no _path)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_proxy.py',
    citation: `O _utils/_proxy.py:1-65${oneBusAway}; A _utils/_proxy.py:1-65${anthropic}; I _utils/_proxy.py:1-65${isaacus} (identical in all three)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_reflection.py',
    citation: `O _utils/_reflection.py:1-42${oneBusAway}; I _utils/_reflection.py:1-42${isaacus} (identical, A adds assert_overloads_in_sync)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_resources_proxy.py',
    citation: `O _utils/_resources_proxy.py:1-24${oneBusAway}; A _utils/_resources_proxy.py:1-24${anthropic}; I _utils/_resources_proxy.py:1-24${isaacus} (identical in all three)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_streams.py',
    citation: `O _utils/_streams.py:1-12${oneBusAway}; A _utils/_streams.py:1-12${anthropic}; I _utils/_streams.py:1-12${isaacus} (identical in all three)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_sync.py',
    citation: `O _utils/_sync.py:1-58${oneBusAway}; A _utils/_sync.py:1-58${anthropic}; I _utils/_sync.py:1-58${isaacus} (identical in all three)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_transform.py',
    citation: `O _utils/_transform.py:1-457${oneBusAway}; I _utils/_transform.py:1-457${isaacus} (identical, A's model_dump also passes __api_exclude__ :221,387)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_typing.py',
    citation: `O _utils/_typing.py:1-156${oneBusAway}; I _utils/_typing.py:1-156${isaacus} (identical, A differs by a type-ignore comment)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_utils/_utils.py',
    citation: `O _utils/_utils.py:1-433${oneBusAway} (extract_files array_format :37-153, O only); I _utils/_utils.py:1-421${isaacus}; A _utils/_utils.py:1-421${anthropic} (A and I identical, and equal to O outside extract_files and deepcopy_minimal)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'py.typed',
    citation: `O py.typed:0${oneBusAway}; I py.typed:0${isaacus} (the empty marker)`,
    clause: RuntimeAdmissionClause.a,
  },
];
