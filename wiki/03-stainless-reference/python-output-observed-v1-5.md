---
title: Python output observed in public Stainless SDKs (v1, part 5, query and body together, header parameters)
sources:
  - https://github.com/plastic-labs/honcho-python-core/tree/9be4f056dd866fde6102220904de433b65211370
  - https://github.com/anthropics/anthropic-sdk-python/tree/40155dac9afd9a8ae5d2bb70e1269a2c2671026e
  - https://github.com/isaacus-dev/isaacus-python/tree/12b6674c5e050a83614c4f50fd0a6f848747aa94
  - https://github.com/OneBusAway/python-sdk/tree/b90fe1f15304f94c8af9ef80c489d118039b48c4
  - https://github.com/lumalabs/lumaai-python/tree/6360134afa6bd6b2255006eada63cec14a31c83f
  - https://github.com/lithic-com/lithic-python/tree/a345491e561d0e7be5878f583d4c73b41ffda101
retrieved: 2026-12-06
---

# Python output observed (v1, part 5: query and body together, header parameters)

This page continues [part 4](python-output-observed-v1-4.md). The conventions and evidence letters of
[part 3](python-output-observed-v1-3.md) apply:
- A = anthropic-sdk-python v0.90.0 `@40155da`;
- I = isaacus-python `@12b6674`;
- O = OneBusAway python-sdk v1.31.0 `@b90fe1f`;
- H = honcho-python-core `@9be4f05`;
- L = lumaai-python `@6360134`;
- lithic = lithic-python v0.130.0 `@a345491`.

lithic is pinned for its surface only: its cache holds one `resources/` file. openai-python v2.54.0 `@03b3ec4` carries
the Castiron banner, so it never counts as evidence ([breaking changes observed](breaking-change-observed-v1.md) §1).
It is named below as a lead only.

Everything here was read from the pinned caches in `test/reference/.cache` (task py-writer-gaps, 2026-12-06). The
search was mechanical:
- every method of every pinned `resources/` module was scanned for a `query=` and a `body=` transform in one body;
- every `extra_headers` merge was scanned for `strip_not_given`.

## 1. Query and body parameters on one method

**Where it is shown.** Among the Stainless pins, only H shows it. H has five methods, all paginated `POST` lists:
- `workspaces.list` (`H resources/workspaces/workspaces.py:135-185`);
- `workspaces.peers.list` (`resources/workspaces/peers/peers.py:120`);
- `workspaces.peers.sessions.list` (`resources/workspaces/peers/sessions.py:47-105`);
- `workspaces.sessions.messages.list` (`resources/workspaces/sessions/messages.py:185-246`);
- `workspaces.sessions.list` (`resources/workspaces/sessions/sessions.py:131`);
- the async twins of all five.

A, I, O, L and the cached lithic file show none.

**The rules H shows.**
- **Signature.** Every argument is keyword-only, after `*`.
  - A required keyword path parameter comes first.
  - Then come the query arguments, alphabetical: `page, reverse, size`.
  - Then come the body arguments: `filters`.
  - Each optional argument is `T | Omit = omit` (`H resources/workspaces/sessions/messages.py:189-193`,
    `resources/workspaces/peers/sessions.py:51-54`).
  - Sorted as one list, `filters` would come first: `workspaces.list` writes `page, size, filters`
    (`H resources/workspaces/workspaces.py:138-140`).
- **One params type.** One `TypedDict` holds the keyword path field, then the query fields, then the body field, in
  the signature's order (`H types/workspaces/sessions/message_list_params.py:11-23`,
  `types/workspaces/peers/session_list_params.py:11-21`).
- **The call.**
  - The body fields go in a dict passed as the call's `body=maybe_transform({...}, x_params.XParams)`, after `page=`.
  - The query fields go in their own dict, passed as `query=maybe_transform({...}, x_params.XParams)`. That is the last
    argument of `make_request_options(...)`, after `timeout=timeout`.
  - Both use the same params type (`H resources/workspaces/sessions/messages.py:229-243`,
    `resources/workspaces/peers/sessions.py:88-101`).
  - A keyword path parameter goes in neither dict.
- **The async twin.** Being paginated, it is a plain `def` that returns its `AsyncPaginator` unawaited. Both transforms
  are the plain `maybe_transform` (`H resources/workspaces/sessions/messages.py:453-461,495-511`,
  `resources/workspaces/peers/sessions.py:128-135,167-182`). The module then imports `maybe_transform` alone
  (`resources/workspaces/peers/sessions.py:10`).
- **The docstring.** `Args:` follows the signature's order and leaves out the undocumented `filters`
  (`H resources/workspaces/sessions/messages.py:203-213`), as for any other undocumented argument
  ([part 2](python-output-observed-v1-2.md)).

**What stainlex writes from this (task py-writer-gaps).**
- `orderRequestFields` puts the body fields after the others in each group (required, then optional). It does so only
  when the fields hold both query and body params, so every other method keeps its order.
- `renderParamsTransforms` writes one transform per location.
- Both go through the one params type.

**UNCONFIRMED.**
- **A call that is not paginated.** No Stainless pin shows one. Stainless writes `self._post(path, body=...,
  options=make_request_options(..., query=...), cast_to=...)`, with `await async_maybe_transform` in the awaited async
  twin. That is H's pairing composed with the single-location forms already cited
  (`O resources/arrival_and_departure.py:78-97`, `I resources/embeddings.py:101-117,194-196`).
- **A required body field beside a required query field.** H's methods have neither, only a required keyword path
  parameter. The body-last split is therefore applied within each group.
- **Still refused.** Query and body together beside a stream, or beside a body that is not JSON. No pin shows either
  (`Unsupported/NotYetWritten`, `query and body parameters together`).
- **H's own five methods are still refused by stainlex, for another reason.** Their body schema is a union of a model
  and `null`, which the SDK model sends whole (`a body sent whole`). H writes that body's one property, `filters`, as
  an argument. The writer rules above are tested on `test/fixtures/target-python/query-and-body`, an operation shaped
  like `messages.list`, and on the conformance scenario `f19-query-and-body`.

## 2. Header parameters

**The one shown form is a list.** A's methods with a header parameter all take `betas`:
- the argument is a list, `betas: List[AnthropicBetaParam] | Omit = omit` (`A resources/models.py:48`);
- it is merged as `extra_headers = {**strip_not_given({"anthropic-beta": ",".join(str(e) for e in betas) if
  is_given(betas) else not_given}), **(extra_headers or {})}` (`A resources/models.py:77-80`).

Every A method with a header merge has this shape, across `resources/models.py`, `completions.py`, `beta/files.py`, `beta/models.py`,
`beta/messages/batches.py`, `beta/messages/messages.py` and `beta/skills/*.py`. The beta files also add a fixed beta
value to the join. The stainlex writer already writes this form (task 478).

**No scalar header parameter is shown.**
- I, O, H and L have no `strip_not_given` header merge at all. Their only `extra_headers` lines set a fixed `Accept` or
  `Content-Type`, for example `L resources/generations/generations.py:231` and
  `H resources/workspaces/sessions/messages.py:291`.
- The cached lithic file has none.
- openai-python v2.54.0 merges only the `openai-beta` list, in A's form (`resources/beta/responses/input_items.py:88-91`),
  and is Castiron in any case.
- No pinned SDK's generated tests pass a header keyword argument.

So a scalar header parameter, such as lumaai's synthetic regeneration patch 07 (`X-Adoption-Trace`, an optional
string) or the conformance fixture's `x-trace-id`, stays refused as `a header parameter` (UNCONFIRMED, owner F22). That
covers how its value is converted, its merge form, its argument name and its place in the signature. The list form
must not be extended to a scalar without a pin that shows one.

## `id` words in type names (follow-up 481-T, 2026-12-06)

Read from the pinned caches. The writer's rule is in the [F22 surface notes](../02-spec/f22-python-surface-2.md).

| Observation | Evidence |
|---|---|
| A plural `ids` word after another word is written `IDs`, in the resource classes, the response type and its nested class | O `resources/route_ids_for_agency.py:23`, `types/route_ids_for_agency_list_response.py:11,14,22`, `resources/stop_ids_for_agency.py:23`@b90fe1f |
| The same in `types/__init__`, the `api.md` headings, the client imports and the generated test classes | O `types/__init__.py:36,38`, `api.md:115,151`, `_client.py:90,92`, `tests/api_resources/test_route_ids_for_agency.py:17,59`@b90fe1f |
| The singular in a camelCase wire word is `ID`: the item of `nearbyStopIds` is `…DataEntryNearbyStopID` | O `types/arrivals_and_departures_for_location_list_response.py:277`@b90fe1f |
| The module keeps `ids` as one snake_case word | O `types/route_ids_for_agency_list_response.py`@b90fe1f |
| No class name has an `Id` or `Ids` word after another word, and none has another plural initialism (`Urls`, `URLs`, `Apis`) | A, I, O, L, lithic and H, their whole `src/` trees |

Go writes the same words the same way ([Go part 16](go-output-observed-v1-16.md)). A leading or bare `ids`, and any
other plural initialism, are shown by no pin (UNCONFIRMED).
