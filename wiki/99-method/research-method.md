---
title: Research method
date: 2026-10-28
---

# Research method

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Its whole specification rests on research into what Stainless actually did.
This page records how that research was run, so it can be repeated or challenged.

---

## Sources, in order of authority

1. **Stainless's own documentation** at `www.stainless.com/docs/…`, plus its changelog and blog. This is
   authoritative for config keys, extensions, diagnostics, editions and workflow.
2. **Real Stainless-generated SDK repositories** (Lithic, OpenAI, Anthropic, Cloudflare, Dodo Payments,
   Courier, Arcade). These are authoritative for what the generator actually emitted: READMEs, `api.md`,
   `.stats.yml`, branches, release-please files and workflows. Lithic is treated as closest to the
   generator's defaults, because OpenAI customises heavily.
3. **Third-party write-ups** (Scalar, WorkOS, Cloudflare, The New Stack). Used only for the wind-down and
   for prior art. Competitor-authored sources are flagged as such.

The machine-readable config schema (`app.stainless.com/config.schema.json`) returned HTTP 522 live, but a
Wayback capture dated 2026-05-17 was recovered in round 2 ([raw 07](raw/07-reference-research.md)). The
round 1 record of attempts is in [raw 01](raw/01-config-schema.md). Settled as
[D16](../06-decisions/decision-log.md).

---

## How it was run

| Round | Who | Scope | Output |
|---|---|---|---|
| 1 | Three parallel research agents (web only) | (a) the config schema, (b) the generated SDK runtime and per-target options, (c) platform and workflow | [raw 01](raw/01-config-schema.md), [raw 02](raw/02-sdk-runtime-and-targets.md), [raw 03](raw/03-platform-and-workflow.md) |
| 1b | Orchestrator | Verified the wind-down by fetching the announcement directly; prior-art search (Forge, stainful, Scalar…); schema recovery attempts | [raw 04](raw/04-wind-down-and-prior-art.md) |
| 2 | Four parallel writing agents, each with its own folder | Spec F1–F19, spec F20–F46, the Stainless reference, migration. Each did further targeted research and saved notes | `raw/05`–`raw/08` (see [index](index.md)) |
| 3 | Fresh-eyes review agent | Coverage (every key and extension mapped), invented keys, verbatim copying | Fixes applied to pages; findings summarised in [coverage](coverage.md) |

---

## Rules every researcher followed

- **Paraphrase, never copy.** Stainless documentation is copyrighted. Pages describe behaviour in our own
  words and cite the source.
- **Cite with a date.** Every claim carries its URL and "retrieved 2026-10-28". Because the Stainless docs
  may disappear with the wind-down, every source also has an archive copy at
  `https://web.archive.org/web/2026*/<url>`.
- **UNCONFIRMED, not guessed.** Anything not verified against a source is labelled UNCONFIRMED and listed
  for follow-up. No key, default or code is invented.
- **Raw files are immutable.** If a raw finding turns out to be wrong, the wiki page that uses it is
  corrected and the discrepancy noted there. The record itself is not rewritten.

---

## Known limits

- Prices beyond the free tier are UNCONFIRMED ([pricing and tiers](../03-stainless-reference/pricing-and-tiers.md)).
- C# runtime behaviour is the least verified of all the targets.
- `app.stainless.com/transition` (the official transition-help page) returned HTTP 522 throughout.
- Documentation captured on 2026-10-28 may describe a product that was already frozen. The wind-down
  announcement dates from 2026-05-18.
