import { type IRuntimeProvenanceEntry, RuntimeAdmissionClause } from '@stainlex/writer-kit';

/** O, OneBusAway python-sdk v1.31.0: the vintage reproduced (M5 design §3.0.2). */
const oneBusAway = '@b90fe1f';
/** A, anthropic-sdk-python v0.90.0: an older, heavily customised SDK. */
const anthropic = '@40155da';
/** I, isaacus-python v0.16.0: the stock SDK closest to O's vintage. */
const isaacus = '@12b6674';

/**
 * The evidence for every runtime file the Python writer ships, keyed by its path in the package
 * folder (review focus 5): the bannerless runtime core (`runtime/src/`), the templates
 * (`runtime/templates/`: the two bannered ones, admitted the way Go admits its bannered,
 * writer-built `aliases.go`, and the slotted `_response.py` and `_streaming.py`), and the JSON Lines
 * decoder (`runtime/conditional/`).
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
 * - `_oauth.py` (`runtime/oauth/`, shipped only with an OAuth2 client-credentials scheme) and the
 *   `security` option of `_models.py`, `_types.py` and `_base_client.py` are written to the F11
 *   contract, never copied. The file is clause `contract`; the option is a recorded delta of three clause
 *   (a) files, because one path has one entry. The option is a template slot, written only with
 *   per-endpoint security: P alone has it, and L, O, I, A, H and lithic do not (M7 parity round 3).
 * - `deepcopy_with_paths` in `_files.py` is O-only (`contract` in design §3.0.2). It is written to
 *   O's shape and wired to no option. The rest of `_files.py` is (a), on A and I.
 * - Two names vary per SDK and are filled in by `RuntimeFilesService`:
 *   - The package name, which `_logs.py` and `_resources_proxy.py` use.
 *   - The `<prefix>_LOG` variable, which `_logs.py` reads. It is `ANTHROPIC_LOG`, `ISAACUS_LOG` and
 *     `ONEBUSAWAY_SDK_LOG`, so it follows the environment variable prefix in all three.
 * - `_base_client.py` is tasks 406 and 407's: everything I and O share, the stream, raw-response,
 *   cast-override and response-class paths included (task 407).
 * - Task 415 changes three files, each recorded in its own citation below: `_base_client.py` (the
 *   `_omit_stainless_headers` attribute and the wiring of the log filter, 8 lines, the wiring after P's
 *   `_base_client.py:65,106@5e36cd3`, the attribute itself UNCONFIRMED), `_utils/_logs.py` (credential redaction in log lines, F18
 *   contract 8) and `_decoders/jsonl.py` (the `on_event` handlers a line can match, F14 contract 6,
 *   which makes it a template). None of the three has a source for the change, so each is written to
 *   the contract and UNCONFIRMED against Stainless.
 * - `_models.py` is O's whole module (task 407). `EagerIterable` is O-only (80 lines, a newer
 *   vintage than I's) and is written private-shaped and wired to nothing, as O ships it.
 * - The templates `_exceptions.py` and `_resource.py` carry the banner, as in I and O. They are
 *   task 325's slices: the error classes and their messages. `_resource.py` is whole since task 410:
 *   `SyncAPIResource` and `AsyncAPIResource` bind the client's five verbs and `get_api_list`. Its
 *   async client, `Async<Client>`, is named only for type checking until task 411 writes it.
 *   Task 407 adds `APIResponseValidationError`.
 * - `_response.py` and `_streaming.py` are bannerless, as in I and O, and are templates only because
 *   they name the client and hold slots. `_streaming.py`'s event loops hold the `on_event` handlers,
 *   written to the F14 contract: the default renders the stock loop, and whether A's customised
 *   dispatch (`A _streaming.py:89-114`) is generator output is UNCONFIRMED. `_response.py`'s JSON
 *   Lines blocks are A's, kept only when the decoder ships.
 * - `_decoders/jsonl.py` exists in A alone and is admitted by clause (c), names and signatures only:
 *   the bannered `A resources/beta/messages/batches.py:363,413` returns and casts to it. Its private
 *   reading of lines follows the F14 contract (a blank line is skipped).
 */
export const pythonRuntimeProvenance: readonly IRuntimeProvenanceEntry[] = [
  {
    path: '_base_client.py',
    citation: `I _base_client.py:1-2127${isaacus}; O _base_client.py:1-2131${oneBusAway} (4 lines: O alone keeps a query written into the call's URL, :543-546. Retries :717-808, headers :435-459, platform headers :2058-2067, default HTTP clients :814-843,1373-1424. The stream, raw-response, cast-override and response-class paths :363-373,474-475,615-657,936-1145,1099-1151,1683-1735. Also security, a per-request option: P shows the option, make_request_options(security=...) P _base_client.py:2095,2122-2123@5e36cd3, and the value there is a per-scheme boolean dict, not a list of alternatives, so the alternatives value is private (UNCONFIRMED). Also '_omit_stainless_headers', a class attribute a client sets for 'omit_stainless_headers': '_build_headers' then adds no retry-count or read-timeout header and 'platform_headers' gives '{}', and no admitted Python source shows it (UNCONFIRMED), 6 lines added to O's :435-459 and :2058-2067. Also the wiring of the log filter, 2 lines (the import and log.addFilter on the module logger) for F18 contract 8: openai-python 2.53.0 attaches its filter the same way, P _base_client.py:65,106@5e36cd3. 8 lines added in all)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_decoders/jsonl.py',
    citation: `A _decoders/jsonl.py:1-123${anthropic} (JSONLDecoder :13, AsyncJSONLDecoder :70, A only); A resources/beta/messages/batches.py:363,413${anthropic} (the bannered caller: names and signatures). Its line loop is rewritten to hold each line as a 'ServerSentEvent' and to apply the 'streaming.on_event' handlers a line can match (F14 contract 6, ruling ON-62, slots 'jsonlLineHandlers' and 'asyncJsonlLineHandlers'), and to give the connection back however the loop ends, as '_streaming.py' does, and the file is a template since task 415`,
    clause: RuntimeAdmissionClause.c,
  },
  {
    path: '_compat.py',
    citation: `O _compat.py:1-226${oneBusAway}; A _compat.py:1-232${anthropic} (6 lines: A's own model_parse_json); I _compat.py:1-219${isaacus} (11 lines: the by_alias pass-through is newer)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_exceptions.py',
    citation: `O _exceptions.py:1-108${oneBusAway} (APIResponseValidationError :47-54, Connection error. :70, Request timed out. :76); I _exceptions.py:1-108${isaacus} (identical once the client name is normalised). No request_id on APIStatusError, as O, lithic, I, L and H: A and P read different headers (A _exceptions.py:66,73@40155da 'request-id', P _exceptions.py:98,104@5e36cd3 'x-request-id'), so whether it is customer code is UNCONFIRMED (M7 parity round 3, dropping task 425 fix round 1's 2 lines)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_files.py',
    citation: `O _files.py:1-125${oneBusAway}; A _files.py:1-123${anthropic}; I _files.py:1-123${isaacus} (the body agrees, O fixes the f-string at :102); O _files.py:128-173${oneBusAway} (deepcopy_with_paths, O only, written to the contract)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_models.py',
    citation: `I _models.py:1-872${isaacus}; O _models.py:1-952${oneBusAway} (80 lines: O alone has EagerIterable, :409-476. construct :203-268, construct_type :562-679, DiscriminatorDetails :690-728, validate_type :812-817, FinalRequestOptions :889-952 with the raw-response header strip :920-926. Also security, a per-request option: P shows the field, FinalRequestOptions.security P _models.py:933,949@5e36cd3, and the value there is a per-scheme boolean dict, not a list of alternatives, so the alternatives value is private (UNCONFIRMED))`,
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
    path: '_response.py',
    citation: `O _response.py:1-835${oneBusAway} (APIResponse :275, AsyncAPIResponse :377, the raw and streamed wrappers :650-817); I _response.py:1-830${isaacus} (7 lines: O passes the call's options to a stream, the older vintage does not); A _response.py:33,142-161${anthropic} (the JSON Lines import and branch, kept only with the decoder)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_streaming.py',
    citation: `O _streaming.py:1-338${oneBusAway} (the stock loop :54-65,120-131); I _streaming.py:1-333${isaacus} (11 lines: O passes the call's options to a stream, the older vintage does not. The stock loop :50-62)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: '_types.py',
    citation: `O _types.py:1-273${oneBusAway} (NotGiven :130-160, Omit :163-184, RequestOptions :119-126, ArrayFormat :50-51); I _types.py:1-270${isaacus} (3 lines: ArrayFormat lives in its _qs.py); A _types.py:1-272${anthropic} (A adds HttpxBinaryResponseContent. Also security, a per-request option: P shows the key, RequestOptions.security P _types.py:128@5e36cd3, and the value there is a per-scheme boolean dict, not a list of alternatives, so the alternatives value is private (UNCONFIRMED))`,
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
    citation: `O _utils/_logs.py:1-25${oneBusAway} (ONEBUSAWAY_SDK_LOG :17); A _utils/_logs.py:1-25${anthropic} (ANTHROPIC_LOG); I _utils/_logs.py:1-25${isaacus} (ISAACUS_LOG, identical once the prefix is normalised). Also credential redaction, F18 contract 8, written to the contract: 'SensitiveValuesFilter', which redacts the headers and params of the request options line, the URLs and the response headers a record is given, as '***', and 'register_credential_names', through which a client adds the header and query names its schemes send a key in (68 lines added, openai-python 2.53.0 'SensitiveHeadersFilter', 'P _utils/_logs.py:11-41@5e36cd3', redacts three header names as '<redacted>', a narrower filter than the contract's, so 'SensitiveValuesFilter' stays UNCONFIRMED)`,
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
    path: '_oauth.py',
    citation: `I _base_client.py:915,986${isaacus} (the \`_prepare_options\` hook the token is attached in, called once per attempt, async at :1494,1570). Written to the F11 contract (OAuth2 client credentials), which no pinned Python SDK has, so the file is private and never a public shape (M5 design §3.0.2)`,
    clause: RuntimeAdmissionClause.contract,
  },
  {
    path: 'py.typed',
    citation: `O py.typed:0${oneBusAway}; I py.typed:0${isaacus} (the empty marker)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'tests/conftest.py',
    citation: `O tests/conftest.py:1-84${oneBusAway}; I tests/conftest.py:1-84${isaacus} (identical once the client and package names are normalised, the test client's option constants and arguments are filled per SDK, \`api_key = "My API Key"\` at :48 in both)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'tests/utils.py',
    citation: `O tests/utils.py:1-167${oneBusAway}; I tests/utils.py:1-167${isaacus} (identical once the package name is normalised, \`assert_matches_type\` and \`update_env\` written fresh to the same behaviour)`,
    clause: RuntimeAdmissionClause.a,
  },
  {
    path: 'tests/test_client.py',
    citation: `O tests/test_client.py:115-1032,1033-1967${oneBusAway}; I tests/test_client.py:114-1009,1010-1930${isaacus} (task 421 delta: a subset written fresh to topic 12's list, multipart arrays O :544 I :527 and binary upload O :574 I :557 among it, the async class keeps a subset, the transport, iterator-upload, deprecated-body, timeout-leak and platform tests are left out)`,
    clause: RuntimeAdmissionClause.a,
  },
];
