---
title: stainlex adopt
description: "Adopt a Stainless-generated SDK repository: regenerate its baseline in a scratch clone, classify the drift, commit and verify the adoption, and with --push publish it (F46)."
order: 2
group: Migrate
---

# stainlex adopt

<!-- generated:start -->
**Usage**

```sh
stainlex adopt <repo> [flags]
```

**Arguments**

- `repo`: the Stainless-generated repository: a clone or a git clone --mirror

**Flags**

- `--frozen-at <time>`

  when Stainless was frozen, as an ISO 8601 time (required)

- `--config-repo <path>`

  the config's repository, to date-pair the inputs of a repo whose .stats.yml has no hashes

- `--transformed-spec <path>`

  the exported transformed spec, compared with stainlex's (location UNCONFIRMED)

- `--bot-identity <identity>`

  the adoption commit's author, the customer's codegen bot, as 'Name <email>'

- `--push`

  push the adoption and open its pull request

- `--resume`

  resume the adoption recorded in the scratch clone

- `--rollback`

  roll back the adoption recorded in the scratch clone

**Global flags**

Every command also takes the [global flags](../global-flags.md): `--spec`, `--allow-remote-refs`, `--config`, `--format`, `--fail-on`, `--verbose`, `--debug`, `--help`.
<!-- generated:end -->

## Rules

TODO: write this section.

## Examples

TODO: write this section.

## Exit codes

TODO: write this section.

## See also

TODO: write this section.
