---
title: Decision log — phase 1, M2
count: 19
date: 2026-11-06
---

# Decision log — phase 1, M2

These are the decisions about **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration, taken while planning milestone M2 of phase 1. They continue
the numbering of [decision log — phase 1](decision-log-phase-1.md), which holds D19–D59. That page was split
here to stay within the page budget.

The user approved the [M2 design](../07-implementation/phase-1/m2-design-v1.md) and its
[appendix](../07-implementation/phase-1/m2-design-appendix-v1.md) on 2026-11-06.
- **D60–D63** are the user's first rulings on the recon (M2-1 to M2-4).
- **D64–D78** are the answers to the builder check and the design's register (M2-5 to M2-12).

`M2-Q<n>` cites the design's register (appendix §A). A*n* and B*n* are the recon ids it carries.

---

### D60 — M2 is three stacked milestones

Decided by the user on 2026-11-06 ([M2 design](../07-implementation/phase-1/m2-design-v1.md) §2, §4).

- **M2a, the runtime foundation:**
  - the quick wins and the F20 minimal harness;
  - the runtime restructure;
  - then F10, F12, F16, F11, F19, F13 and F18.
- **M2b, the new capabilities:** F15, F14 including WebSockets, F17, and the F20 completion with its CLI.
- **M2c, the complete TypeScript target:** F21, F34 and F35.
- This settles A2 (the minimal harness comes first). F18 lands in M2a, before F15 and F14, so B1 is met.

### D61 — The runtime-shape reference is Anthropic TS SDK 0.85.0

Decided by the user on 2026-11-06 (A1; design §2).

- The source installed at `node_modules/@anthropic-ai/sdk/src/` is the primary reference for runtime shape.
- lithic notes apply only where Anthropic has nothing: environments, `cursor_id` and webhooks.
- The pages that still name lithic-node v0.143.0 as the runtime reference are amended in M2a
  (design appendix §D).

### D62 — The runtime converges on the reference base-class shape first

Decided by the user on 2026-11-06 (A4, B2; design §5.1).

- The request logic moves into a client base class before F10, F11 and F12 are built.
- A runtime base-class template is spliced into the generated `client.ts`. D71 (below) sets its
  mechanism.

### D63 — WebSockets are built in M2b

Decided by the user on 2026-11-06 (B4), against the recommendation to defer them.

- F14 acceptance 5 is M2b scope for TypeScript.
- WebSocket defaults stay UNCONFIRMED. They are researched under D38 before the build (M2-Q24).

### D64 — The proof of M2 (M2-Q1)

Decided by the user on 2026-11-06 (design §9).

- **The gate:**
  - `stainlex conformance --target typescript` is green on Node 24, with the matrix gaps recorded;
  - the Anthropic 0.85.0 `tests/api-resources` compile case passes
    ([parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md) §5).
- The Cloudflare benchmark is reported against ≤ 9 pruned methods, and is not a gate.

### D65 — F18-a lands inside the base-class restructure (M2-Q2)

Decided by the user on 2026-11-06, as recommended.

- The real `APIPromise`, with its props and controller, lands in M2a step 2b together with the base class,
  because the reference's `request()` returns one.

### D66 — Existing vitest acceptance tests become scenarios (M2-Q3)

Decided by the user on 2026-11-06, as recommended.

- `f11-acceptance-1` and `f13-acceptance-1..5` are re-expressed as conformance scenarios.
- The vitest specs stay as writer tests under non-acceptance names.

### D67 — The header merge order follows Anthropic (M2-Q4)

Decided by the user on 2026-11-06.

- The order is: idempotency, then platform headers, then auth, then `defaultHeaders`, then body headers, then
  per-request headers.
- Resource default headers go after the client defaults. That placement is UNCONFIRMED.
- Anthropic's own `anthropic-version` and browser-access headers are not copied.
- F10 contract 7 is amended to match.

### D68 — Scenarios assert jitter bands (M2-Q5)

Decided by the user on 2026-11-06, as recommended.

- Exact-jitter checks stay in runtime unit tests.
- F12 acceptance 1 is reworded to "within the band".

### D69 — The conformance driver is a writer-kit port (M2-Q6)

Decided by the user on 2026-11-06, as recommended.

- `IConformanceDriver` lives in writer-kit, and the TypeScript writer emits its driver.

### D70 — Localhost-only conformance and the fixture run (M2-Q7)

Decided by the user on 2026-11-06, as recommended.

- Fixture hosts are `*.conformance.invalid`.
- The driver's `fetch` guard rewrites them and rejects any other origin, and the child gets a scrubbed env.
- Fixtures are compiled with the workspace `tsc`, offline, and run as a Node child process.

### D71 — `client-base.ts` is a typed code template with value slots (M2-Q8)

Decided by the user on 2026-11-06, superseding the rename-only template.

- The writer fills the template's named value slots from the SDK model, and writes the result at the top of
  the generated `src/client.ts`. The template is never shipped as its own file.
- The slots are listed in [design appendix](../07-implementation/phase-1/m2-design-appendix-v1.md) §E.
- Architecture v2 and code conventions §0 are amended to say that this one runtime file is templated.

### D72 — The runtime matrix (M2-Q9)

Decided by the user on 2026-11-06.

- Node 22 and Bun are installed locally.
- Node 18 and Deno are recorded as gaps until M3's Linux CI.

### D73 — Parameter-level extensions are M2a quick wins (M2-Q10)

Decided by the user on 2026-11-06, as recommended.

- Parameter `x-stainless-skip` (41 Cloudflare Errors) and `x-stainless-deprecation-message` (19 Errors) are
  honoured in M2a.
- **Correction (2026-11-06):** the label "parameter" is wrong. The lint at `2b24b94` places none of the 60
  Errors on a parameter. The 41 skips sit on component-schema roots (37), on `allOf` entries (3) and on one
  request-body schema; the 19 deprecation messages sit on component-schema roots. The parameter and
  operation placements are 11 `OAS/ExtensionMisplaced` Warnings, not Errors. The decision stands: the 60
  Errors are honoured in M2a, as [M2a foundation plan](../07-implementation/phase-1/m2a-foundation-plan-v1.md)
  task 9 scopes them (cross-plan assumption 1).

### D74 — Housekeeping and branches (M2-Q11)

Decided by the user on 2026-11-06. The branch base was changed by the user on the same day.

- `.superpowers/sdd/` is kept until the design is approved.
- The private real-API check runs at M2a start.
- `m2a-runtime` branches off `main` at `e73270d`, after PRs #1 and #2 were merged.
- `m2b-capabilities` stacks on `m2a-runtime`, and `m2c-typescript` on `m2b-capabilities`.
- The two-agent cap on parallel work is lifted.

### D75 — Where Anthropic evidence is recorded (M2-Q12)

Decided by the user on 2026-11-06, as recommended.

- Each Anthropic 0.85.0 read is recorded as a dated, paraphrased append to
  [TypeScript output observed](../03-stainless-reference/typescript-output-observed.md), citing the `src/`
  path and the version, before code relies on it.
- `wiki/99-method/raw/` is not modified.

### D76 — D2-a request and response variants are built in M2c (M2-Q29)

Decided by the user on 2026-11-06, following D64.

- The `X`/`XParam` variants are built in M2c, at about 6 days, so the compile case can pass.
- The compile case runs first in M2c, to measure the rest of the gap.

### D77 — Conformance scenarios use neutral names

Decided by the user on 2026-11-06, from the builder check.

- Scenario paths, options, arguments and request options use the config and wire spelling, snake_case as in
  `stainless.yml`.
- Each target's driver maps them through the SDK model's casing.

### D78 — Fixture SDKs' third-party dependencies

Decided by the user on 2026-11-06, from the builder check.

- `standardwebhooks` and `ws` are pinned devDependencies of `@stainlex/conformance`.
- Fixtures are built inside the workspace, so Node resolves those packages offline.
- The generated SDK still declares them as F21 requires (`ws` as a conditional peer, D23).
