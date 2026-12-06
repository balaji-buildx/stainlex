---
id: F23
title: Go target, dated update notes
status: notes
area: target
phase: 2
depends_on: [F23]
stainless_keys: []
---

# Go target: dated update notes (2026-12-06)

These notes continue the [F23 status page](f23-go-status.md), which is at its page budget.

## 2026-12-06: Go keeps a declared model's name, and leaves out one no method reaches (task 639 Go 4d)

- **Class-clash names.** The Go target writes a declared model under the name it had before the SDK model's class-clash
  rename (`IModelDefinition.nameBeforeClassRename`, `GoNamingService.restoreClassClashNames`), as H's
  `SnapshotSchedule` and K's `ChannelData` are written beside their `…Service`. TypeScript keeps its rename (controller
  ruling; [Go output observed, part 23](../03-stainless-reference/go-output-observed-v1-23.md), section 1).
- **Unreached declared models (D113, UNCONFIRMED).** Go leaves out a declared model no method reaches unless
  `force_generation: true` keeps it (`IModelDefinition.isMethodReached`, `isWrittenModel`), as H leaves out
  `BuildPolicy` and `PortMapping`. TypeScript and Python still write every model (part 23, section 2).
- **Forced closure and conservative reach (fix round 2).** A model a `force_generation` model names is written with it,
  and a model a bound operation names anywhere in the spec (an error response, an unwrapped envelope) counts as reached.
- **anthropic-go's stream event models.** stainlex's derived anthropic config links no `stream_event_model`, so
  `MessageStreamEvent`, its member events and the deltas only they reach are left out, though anthropic-sdk-go writes
  them. Owner: phase 3, re-checked with D113 against the real config if it is ever published (D112).
- **hypeman-go 0.21.0** measures checks 1 / 2 / 3 at passed 0 / passed 0 / failed 1. Check 3's one row is the empty
  baseline recording, which D108 gives to phase 3.

**Acceptance 3, dated note (2026-12-06).** Acceptance 3 is closed under D108 and D113: hypeman-go, the migrated Go SDK
the parity check runs against, passes checks 1 and 2 with 0 differences, and its wire-equality part is phase 3's
(D108). The check-2 result rests on D113, an UNCONFIRMED one-pin rule that phase 3 re-checks against more Go pins.

## Update, 2026-12-06: the Go writer is shipped (task 520-G)

`GoWriter.releaseState` is `shipped`, so `stainlex build`, `lint`, `watch` and the action write an enabled `targets.go`
(before, only `stainlex conformance --target go` built it). `init` still writes TypeScript only; see the
[F9](f09-config-bootstrap.md) note of this date. The page's status is the controller's to move.
