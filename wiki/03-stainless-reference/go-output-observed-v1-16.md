---
title: Go output observed in public Stainless SDKs (v1, part 16)
sources:
  - https://github.com/OneBusAway/go-sdk/tree/f279718
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
  - https://github.com/knocklabs/knock-go/tree/4b86a0d
  - https://github.com/kernel/hypeman-go/tree/8dd4897
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704
retrieved: 2026-12-05
---

# Go output observed (v1, part 16): plural id words, method order, inline objects of a declared model

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[15](go-output-observed-v1-15.md). The keys O (OneBusAway go-sdk), L (lithic-go), K (knock-go), H (hypeman-go), A
(anthropic-sdk-go), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing
from the repositories was executed. The sources were read in stainlex's pinned reference cache
(`test/reference/.cache`).

Task 638 (M7 parity round 3, Go) settles three things the earlier rounds left open.

## 1. Plural id words

| Shape | Citation |
|---|---|
| A plural `ids` word after another word is written whole: `routeIds` is `RouteIDs`, `staticRouteIds` is `StaticRouteIDs`, `stopIds` is `StopIDs` | O shared/shared.go:409-410@f279718; O scheduleforroute.go:125@f279718 |
| In the middle of a name too: the resource `route_ids_for_agency` is `RouteIDsForAgencyService`, `NewRouteIDsForAgencyService`, in `routeidsforagency.go`; a client field `RouteIDsForAgency` | O routeidsforagency.go:18-31@f279718; O client.go:33, 94@f279718 |
| The same for a snake_case name: `player_ids` is `PlayerIDs`, `network_claim_ids` is `NetworkClaimIDs` | K recipientchanneldata.go:74@4b86a0d; L dispute.go:229@008aeaf |
| The list item of such a property is singular, `NearbyStopID` | O arrivalsanddeparturesforlocation.go:95@f279718 |

- **Written:** an exported name or a resource's type prefix in which a word `ids` has a word before it
  (`GoNamingService`), at the end or inside the name.
- **Not changed:** a bare `ids`. No pinned Go SDK writes one as a Go identifier, so it keeps the existing `Ids` of
  stainlex's query snapshot (part 1's closed initialism list is for words, not their plurals). A leading `ids`
  (`ids_filter`) and a local name (`routeIds` as an argument) are UNCONFIRMED and stay as written.

## 2. The order of a resource's methods

| Shape | Citation |
|---|---|
| Config `list`, `retrieve`: the file declares `Get`, then `List` | O arrivalanddeparture.go:42, 54@f279718, config test/fixtures/config/real/OneBusAway-sdk-config/stainless.yml:97-102 |
| Config `list create get update delete standby restore fork start stop logs stat stats wait`: the file declares `New Update List Delete`, then `Fork Get LogsStreaming Restore Standby Start Stat Stats Stop Wait` | H instance.go@8dd4897, config test/fixtures/config/real/kernel-hypeman-9f6b1712/stainless.yml:87-101 |
| `New Get Update List Delete`, then `ConvertPhysical Embed GetEmbedHTML GetEmbedURL Provision Reissue Renew GetSignals GetSpendLimits SearchByPan WebProvision`; the config names `retrieve_signals`, `retrieve_spend_limits` are the Python SDK's | L card.go:53-363@008aeaf; lithic-python-0.130.0 api.md:307-317 |
| `New Get List Delete`, then `Cancel ResultsStreaming` | A messagebatch.go@80df704 |
| `List Delete`, then `AddSubscriptions DeleteSubscriptions Get GetChannelData GetPreferences ListMessages … Set …`: a method named `get` sits among the others | K object.go@4b86a0d |

- **Rule, settled by the five SDKs:** `create`, `retrieve`, `update`, `list`, `delete` first, in that order, those the
  resource has; then every other method by its config name, alphabetically (a method named `get` is one of them: H
  and K). A paged method's `ListAutoPaging` and a streaming method's variant follow their base method.
- stainlex wrote config order until this round. It applies the rule in `listWrittenMethods`, so the service, the
  params and the response structs, the constants and the conformance driver all follow it.
- UNCONFIRMED: the rule for a config that names two standard methods alike, and for a method name that sorts by
  case; no pin shows either.

## 3. Inline objects of a declared model, in a resource file

L's `CardSpendLimits`, a declared model of `cards` that `GetSpendLimits` returns (L card.go:334, 402-426@008aeaf, listed
as a type in lithic-python-0.130.0 api.md:295), has its object properties as `CardSpendLimitsAvailableSpendLimit`,
`CardSpendLimitsSpendLimit` and `CardSpendLimitsSpendVelocity`, each written as a model struct right after it
(L card.go:426, 457, 485@008aeaf). The name is part 15's `<Owner><Property>`. L's OpenAPI document is not in the
cache, so the properties being inline is read from that name, which a `$ref`ed schema would not have. The rule
therefore holds in a resource file as it does in `shared/shared.go` (part 15 section 2), and part 15's UNCONFIRMED label
for it is dropped.

## Related
- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [15](go-output-observed-v1-15.md).
