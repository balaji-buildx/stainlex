---
title: Decision log — phase 3, F49
count: 4
date: 2026-12-17
---

# Decision log — phase 3, F49

These are the maintainer's decisions about **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration, for [F49](../02-spec/f49-postman-collection.md): Postman collection
generation and sync ([F49 design](../07-implementation/phase-3/f49-postman-design-v1.md)). They continue the numbering
of the phase 3 logs: [decision log — phase 3](decision-log-phase-3.md) ends at D141 on `develop`, and the M17 and M18
plans (D142–D154, approved 2026-12-15) sit on the `docs/m17-monitor-gaps-plan` branch, not yet merged; F49 starts at
D155 so the numbers never collide. F49 has its own page, as M18 does, because the phase 3 log is near the page budget
and the M17 branch appends to it.

D155 to D158 record the maintainer's rulings of 2026-12-17. The choices still open are PC-1 to PC-17 in the design's
§0; none of them is recorded here until the maintainer rules. Each entry says what it costs if wrong.

### D155 — F49, Postman collection generation and sync, has its own F-page

The maintainer's decision (2026-12-17). [F49](../02-spec/f49-postman-collection.md) is added in phase 3, area
`platform`, with no Stainless parity: Stainless had no Postman output. It is built from tasks 1400–1417
([F49 plan](../07-implementation/phase-3/f49-postman-plan-v1.md)).

**Why.** API teams share a Postman collection with each new client and update it by hand on every API change; one spec
change should flow to the collection as it flows to the SDKs. It is a feature of its own, not part of F20's targets
(it writes no SDK) nor F48's monitor (it runs nothing).

**Cost if wrong.** Low. Additive: a command group and a package; nothing in `build` changes.

### D156 — Postman's converter does the conversion, pinned to one exact version

The maintainer's decision (2026-12-17). Postman's open-source `openapi-to-postmanv2` (Apache-2.0) converts the
transformed spec, pinned to one exact version (no range), so Postman maintains the conversion. Stainlex adds a thin
layer only:
- regroup and rename the output to the SDK model: a folder per resource and a request named per SDK method, such as
  `pets.retrieve`, matched by HTTP method plus path;
- drop the endpoints the `stainless.yml` hides or skips;
- emit an environment file holding `baseUrl` and the auth variables.

The layer also makes the output deterministic (P3), because the converter's IDs and faked values are random (design
§1.3).

**Why.** Converting OpenAPI to Postman is Postman's own domain, with many edge cases it already handles and maintains;
stainlex's value is the SDK model's names and the sync.

**Cost if wrong.** Medium. The converter is about 4.9 MB of bundled code and its output can change between versions;
the exact pin and the goldens make every upgrade a reviewed task.

### D157 — Its own command, `stainlex postman`, with no `stainless.yml` key

The maintainer's decision (2026-12-17). F49 is `stainlex postman` with subcommands (proposed: `generate` and `push`,
names page), not part of `build`. No `stainless.yml` key is added or read: stainlex reads that file unchanged and
Stainless has no such key (P1). Every setting is a flag or an environment variable.

**Why.** `build` stays an SDK build with its verdicts and exit codes unchanged, and a team can run the collection
step on its own schedule (after a release).

**Cost if wrong.** Low. A later key would need Stainless to define one; until then flags carry everything.

### D158 — Push to the user's Postman workspace is allowed under P8 (a ruling on P8)

The maintainer's decision (2026-12-17). `stainlex postman push` updates an existing collection in the user's own
Postman workspace through Postman's public API (`PUT /collections/{collectionId}`). It is opt-in (only that command
makes the call) and uses the user's own API key, read from an environment variable. **An opt-in call to a third-party
API, made with the user's own credentials, is allowed under P8**, as the registry publishing of
[F39](../02-spec/f39-publishing.md) runs with the user's tokens in their own CI, and as F48's Runscope bucket pull uses
the user's token. There is no account with stainlex, no hosted service and no telemetry; nothing is sent anywhere but
the Postman API base URL the user runs against. `generate` stays offline. [F42](../02-spec/f42-stainlex-cli.md)'s
"Offline" rule gains this command as an exception through a dated note (task 1415); P8's text is unchanged.

**Why.** The user problem is the sync, not only the file; asking every team to script the Postman API by hand would
leave the manual step in place.

**Cost if wrong.** Low. The command can be removed and `generate`'s file imported by hand; nothing else calls the API.
