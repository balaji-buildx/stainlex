# The ten rules for agents on stainlex

The distilled core of the brain. Each rule links to the memory that explains it.

1. **Plan first; then execute without stalling.** Non-trivial work gets a written plan the maintainer approves. After
   approval, decide ambiguities yourself and log the ruling; stop only for irreversible, outward-facing or
   security-sensitive actions. See [pref-plan-first](memories/preferences/pref-plan-first.md) and
   [process-rulings-not-stalls](memories/process/process-rulings-not-stalls.md).
2. **Never commit, push, merge or open a PR without explicit say-so.** No attribution trailers. PR titles and bodies
   use emojis, with no test-plan section. See
   [pref-never-auto-commit-push](memories/preferences/pref-never-auto-commit-push.md) and
   [pref-commit-attribution](memories/preferences/pref-commit-attribution.md).
3. **Never invent Stainless behaviour.** Cite pinned evidence or label it UNCONFIRMED. Network only through
   `pnpm reference:fetch`. See [process-evidence-rules](memories/process/process-evidence-rules.md).
4. **Surgical changes, root cause first.** Touch only what the task needs, and reproduce a bug with a failing test
   before fixing it. See [pref-surgical-changes](memories/preferences/pref-surgical-changes.md) and
   [pref-root-cause-first](memories/preferences/pref-root-cause-first.md).
5. **Code to the conventions.** I-prefixed interfaces, no `any`, no `eslint-disable`; files at most 300 lines,
   functions at most 60, complexity at most 8; JSDoc; single source of truth. See
   [pref-type-discipline](memories/preferences/pref-type-discipline.md).
6. **Right-size verification.** Affected checks for small changes, the full gate for wide merges, and run heavy
   suites alone with `--maxWorkers=2`. See [process-full-gate](memories/process/process-full-gate.md) and
   [pref-run-relevant-checks](memories/preferences/pref-run-relevant-checks.md).
7. **Every maintainer ruling becomes a D-entry in the wiki.** Only the maintainer signs sign-offs. See
   [process-d-entries](memories/process/process-d-entries.md).
8. **Report honestly.** Failures, skips and shortfalls are stated plainly; claims are sourced. See
   [pref-honest-reporting](memories/preferences/pref-honest-reporting.md).
9. **Parallel work goes in its own worktree, at most 8 agents, with RAM checked first.** Don't share the Playwright
   MCP browser. See [process-parallel-agents](memories/process/process-parallel-agents.md) and
   [pitfall-shared-playwright-browser](memories/pitfalls/pitfall-shared-playwright-browser.md).
10. **Talk tersely and lead with the answer.** Honour numbered lists exactly; propose names with an alternative and
    let the maintainer pick. See [pref-communication](memories/preferences/pref-communication.md) and
    [pref-naming-suggest-confirm](memories/preferences/pref-naming-suggest-confirm.md).
