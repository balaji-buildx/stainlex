---
title: Open questions
count: 5
status: Q11–Q15 open (research under D38), 2026-11-02
---

# Open questions

This page tracks the open questions about **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. All ten questions raised while writing
the specification were answered by the user on 2026-10-28. Each answer is recorded as a decision, D9–D18,
in [the decision log](decision-log.md). The questions M1 opened were answered on 2026-10-31 as D29–D42.
Five questions about Stainless's own behaviour are open, Q11–Q15 below: each has a shipped fallback and
waits on research.

This page is kept so the trail stays legible. Every question was flagged rather than assumed, and each
one carried a recommendation before it was answered.

---

## How the ten were resolved

| Was | Question | Resolved as |
|---|---|---|
| Q1 | Which licence? | **[D9](decision-log.md)**: Apache-2.0, as recommended |
| Q2 | Is the name "stainlex" safe? | **[D10](decision-log.md)**: it stays a working title; a trademark search is run before the first public release |
| Q3 | Which mock server do generated tests use? | **[D11](decision-log.md)**: upstream Prism behind `scripts/mock`, swappable; `steady` is accepted as an alias |
| Q4 | Templates or AST builders? | **[D12](decision-log.md)**: a hybrid of typed code models for declarations, static runtime files and canonical formatters |
| Q5 | Should any feature use an LLM? | **[D13](decision-log.md)**: an optional plugin, off by default; nothing in the build depends on it |
| Q6 | Where does the Studio keep its state? | **[D14](decision-log.md)**: **Postgres**, overriding the git-backed recommendation; git wins on import, and divergence raises a conflict |
| Q7 | Byte parity or public-surface parity? | **[D15](decision-log.md)**: public-surface parity |
| Q8 | How do we confirm the complete config schema? | **[D16](decision-log.md)**: the 2026-05-17 Wayback capture is the newest available, since the Open VSX extension (v0.4.0, 2026-04-06) is older |
| Q9 | Where Stainless SDKs disagreed, which behaviour wins? | **[D17](decision-log.md)**: reproduce Stainless under its editions, with uniformity through an opt-in stainlex edition; C# retries timeouts |
| Q10 | Provisional behaviours and names | **[D18](decision-log.md)**: all confirmed, except that an unknown target name became an **Error** |

---

## What these unblocked

- **The phase 1 implementation plan.** Emit technique (D12), mock server (D11) and the LLM boundary
  (D13) were the last design inputs it needed ([build order](../05-roadmap/build-order.md)).
- **The phase 3 Studio design.** It is now specified against Postgres with git winning on import
  ([F43](../02-spec/f43-studio.md)).
- **The public launch checklist.** It gains a trademark search before anything is published (D10).

New questions go on this page as `Q11` onwards, each with a recommendation, and move to the decision log
once they are answered.

---

## How the M1 questions were resolved

The [M1 design](../07-implementation/phase-1/m1-design-v1.md) (§9) found these items open in the wiki
or in the M0 rulings. The user answered them on 2026-10-31
([decision log, phase 1](decision-log-phase-1.md)).

| Was open in | Question | Resolved as |
|---|---|---|
| M1 scope | Does M1 make a real API build, and which later owners does that pull in? | **D29, D30, D41**: the Atoa SDK builds with all 41 operations; the TypeScript owners its criteria need come forward from M2 |
| D19, F23, F29, F45 | How are criteria needing Go, Terraform, docs or code samples proven before those targets ship? | **D31**: at the SDK-model level, re-checked on output later |
| F2 acceptance 1 | Where does a real customer `stainless.yml` come from? | **D32**: public GitHub repositories, licence permitting, plus a synthetic every-key config |
| F5 (S12) | Where do the worked transform examples come from? | **D33**: archive.org captures, paraphrased into fixtures |
| F3, G49 | Is normalizer `v2` refused or built? | **D34**: built, with a Warning that undocumented differences may remain |
| F1, F42, R26 | May any command fetch a remote `$ref`? | **D35**: only with `--allow-remote-refs`, HTTPS only, verified and cached per run |
| F42, G35 | Is there a default output path? | **D36**: no; a target without `output_path` is refused (exit `2`) |
| F37, G41 | Does the output-folder rule relax in M1? | **D37**: no, it stays strict until F37 |
| Every page | What happens where Stainless behaviour is UNCONFIRMED? | **D38**: research archive.org, else take the closest documented behaviour, label it UNCONFIRMED and record a ruling |
| F4, phase 1 plan §4 | Is `fail_on` a config key? | **D39**: no, a CLI flag only |
| M1 process | How is M1 executed? | **D40**: approved plans, then reviewed tasks committed on a local branch |
| F7 | Must `v1` reproduce Stainless's bugs? | **D42**: yes, with a Warning wherever a `v1` bug changes the output |

---

## Open: Stainless behaviour to research (D38)

M1a needed an answer to each of these before a source could give one. Under
[D38](decision-log-phase-1.md) each shipped the closest documented behaviour as a fallback, labelled
UNCONFIRMED, with a ruling and its cost if wrong. Rulings M*n* are in
`.superpowers/sdd/m1a-model-plan-v1/progress.md`; a "task N" is that plan's task report in the same
folder. Each question closes when research confirms or replaces its fallback, which then becomes a
decision. The research is planned before M1b.

Each question below gives where to look, the shipped fallback, the ruling or task that chose it,
and a recommendation. All five are **UNCONFIRMED, research pending**.

### Q11 — The four normalizer differences no source pins

- **Question:** what output do changed meaning, inconsistent simplification, dropped intersection
  members and orphaned diagnostic locations change between `v1` and `v2`?
- **Where to look:** archive.org `/docs/reference/editions/` and the changelog near 2026-05-06;
  public Stainless SDK diffs at the commit adopting edition 2026-05-06.
- **Shipped fallback:** `v1` and `v2` behave alike for each of the four
  ([F7](../02-spec/f07-models-and-naming.md), task 17 rulings).
- **Chosen by:** ruling M75 (task 17); D34, D42.
- **Recommendation:** keep the fallback; implement each difference as soon as a diff shows its output.

### Q12 — A `default`-only response and a schemaless JSON response

- **Question:** what does Stainless do with an operation whose only response is `default`, and with
  a JSON success response that has no schema?
- **Where to look:** archive.org `/docs/openapi/requirements/`; public SDKs' `api.md`.
- **Shipped fallback:** a `default`-only response is `Response/OnlyDefaultResponse` (Error); a
  schemaless JSON response is typed `unknown` with `Schema/TypeMissing` (Warning).
- **Chosen by:** task 23 (no numbered ruling).
- **Recommendation:** keep both; refusing beats guessing a success type.

### Q13 — Inferred names, `standalone_api`, `use_namespace_in_type_names` and JMESPath values

- **Question:** how exactly are names inferred, what do `standalone_api` and
  `use_namespace_in_type_names` change, and how are JMESPath model values read?
- **Where to look:** `api.md` of public Stainless SDKs; archive.org `/docs/sdks/configure/` and the
  config reference.
- **Shipped fallback:** F7's stated patterns: models matched by schema shape, only the resource's own
  name as prefix, numbered fallbacks for clashes, `Unnamed<Role>` placeholders and nested
  `<Parent><Property>` names; `standalone_api` drops the prefix. A model value is a JSON pointer, a
  JSONPath or a bare schema name; a JMESPath value is read as a bare name and raises
  `OAS/ReferenceNotFound`.
- **Chosen by:** rulings M14, M15, M16, M17, M30, M32, M33; task 16.
- **Recommendation:** check the patterns against Anthropic's `api.md` in M1b's parity case first,
  since that measures the fallback directly.

### Q14 — Where `x-stainless-naming` may stand, and its precedence

- **Question:** where may `x-stainless-naming` stand, and does it take precedence over
  `custom_casings`?
- **Where to look:** archive.org `/docs/openapi/extensions/`.
- **Shipped fallback:** read on a declared model's schema and on an operation. The planned
  precedence is that the config's `custom_casings` wins, but TypeScript refuses the override until
  M1b, so no output applies either yet.
- **Chosen by:** ruling M76 (task 20).
- **Recommendation:** settle it before F7 writes the override in M1b.

### Q15 — `custom: true`, `suggest_all_potential_models`, `Endpoint/NotSpecified` and `x-stainless-auth`

- **Question:** what do `custom: true` and `suggest_all_potential_models` do, when is
  `Endpoint/NotSpecified` raised rather than `Endpoint/IsIgnored`, and is `x-stainless-auth` read
  under `components.securitySchemes`?
- **Where to look:** the archive.org config reference, diagnostics and extensions pages.
- **Shipped fallback:** `custom: true` is refused until [F37](../02-spec/f37-custom-code-preservation.md);
  `suggest_all_potential_models` is a D22 Warning; `IsIgnored` is raised and `NotSpecified`
  reserved; `x-stainless-auth` is read from both the spec and the config, the config winning.
- **Chosen by:** rulings M46, M56; tasks 18, 19 and 20.
- **Recommendation:** keep the fallbacks; research `x-stainless-auth` first, because F11 honours it
  in M1b.
