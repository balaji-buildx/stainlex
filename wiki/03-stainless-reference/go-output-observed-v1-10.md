---
title: Go output observed in public Stainless SDKs (v1, part 10)
sources:
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
  - https://github.com/knocklabs/knock-go/tree/4b86a0d
retrieved: 2026-11-28
---

# Go output observed (v1, part 10): v1 pages

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[9](go-output-observed-v1-9.md). The keys L and K, the citation form and the provenance rule of part 1 apply.
Everything is paraphrased, and nothing from these repositories was executed.

Task 464-P writes the three v1 page forms that a pinned v1 SDK shows whole, and refuses every other form.

## What the pins show

| Shape | Citation |
|---|---|
| L's `cursor_id` page: `Data []T` and `HasMore bool` (`api:"required"`), `JSON` with its `cursorPageJSON` metadata, private `cfg` and `res`, `UnmarshalJSON` and `RawJSON` | L packages/pagination/pagination.go:14-35@008aeaf |
| Its `GetNextPage`: stop on an empty page, then on a present, false `HasMore`, then send the last item's id, read by reflection on its field, as `starting_after` | L packages/pagination/pagination.go:37-69@008aeaf |
| `SetPageConfig`, and the auto-pager with `page`, `cur`, `idx`, `run` and `err`, `New<Page>AutoPager`, `Next`, `Current`, `Err` and `Index` | L packages/pagination/pagination.go:71-121@008aeaf |
| K's top-level next-cursor page: `NextCursor string` and the items, no `has_more`; `GetNextPage` stops on an empty cursor, else sends it in the query. K's parameter is nested, sent as the dotted key `query_options.cursor`, while the method's own param is the object `query_options` | K packages/pagination/pagination.go:255-354, 289@4b86a0d; K providerslack.go:214@4b86a0d |
| K's nested next-cursor page: the cursor in a `page_info` struct field typed `<Page>PageInfo`, a v1 response struct with its own metadata, declared before the page; `GetNextPage` reads `r.PageInfo.After` | K packages/pagination/pagination.go:13-133@4b86a0d |
| A v1 paged method: `var raw`, the options merged, `WithResponseInto(&raw)` prepended, `NewRequestConfig`, `Execute`, then `SetPageConfig`; `<Method>AutoPaging` wraps it in the page's auto-pager | L card.go:92-112@008aeaf; K providerslack.go:52-76@4b86a0d |

## What is written, and its basis

- **The three forms**, each in the query, with no `continue_on_empty_items`, no header and no top-level array:
  - a `cursor_id` scheme whose request is only `next_cursor_id_param` and whose response is only the items,
    `has_next_page` and `cursor_item_id` (L's page);
  - a `cursor` scheme whose request is only a top-level `next_cursor_param` and whose response is only the items and a
    top-level `next_cursor_field` (K's top-level page);
  - the same with the cursor inside a top-level object field that holds nothing else (K's nested page).
- **The fields** are written in config order. `api:"required"` comes from the pagination block's `required`. That
  this is where L's tag comes from is **UNCONFIRMED**, because lithic's config is not pinned.
- **The page's name** is the scheme's name in PascalCase, as on v2, and the struct holder is the page's name plus its
  field's (`EntriesCursorPageInfo`). Both are **UNCONFIRMED**: the naming rule is config-driven.
- **The paged method** is the shared one: v1 merges with L's `slices.Concat` (task 455). K's older
  `append(r.Options[:], opts...)` is a vintage difference, not written.

## What stays refused (phase 3)

- A next cursor with `has_next_page` (`basic`'s `cursor_page`): K shows a next cursor only without `has_more`, and L
  shows `has_more` only with `cursor_id`.
- **A nested request parameter (K's `query_options.cursor`).** K sends it as the dotted key, but its method's own
  param is the object `query_options`, a query object v1 does not write. The SDK model pages a method only when the
  method's own param has the leaf's name. So the dotted key would follow a first request that sent `cursor`, which is
  a form no pin shows.
- A request or response field no form names (no purpose), and an item id nested in the item.
- A backward `cursor_id` cursor (`ending_before`), a body-located cursor, cursor_url, offset, page_number, a
  top-level-array fake_page and `continue_on_empty_items`: no v1 pin shows any of them.

## Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [9](go-output-observed-v1-9.md).
- [F13](../02-spec/f13-pagination.md), [F23](../02-spec/f23-go.md) and the
  [M5 Go plan, tasks 2](../07-implementation/phase-2/m5-go-plan-tasks-2-v1.md) (task 464-P).
