---
title: Python output observed in public Stainless SDKs (v1, part 4, M5 evidence)
sources:
  - https://github.com/openai/openai-python/tree/5e36cd326fa2ebe00260386e7a27fe1c8c02d4fd
  - https://github.com/anthropics/anthropic-sdk-python/tree/40155dac9afd9a8ae5d2bb70e1269a2c2671026e
retrieved: 2026-11-22
---

# Python output observed (v1, part 4: M5 evidence)

This page continues [part 3](python-output-observed-v1-3.md), whose conventions and evidence letters apply (A =
anthropic-sdk-python `@40155da`, P = openai-python v2.53.0 `@5e36cd3`). It records the forms M5 task 480 writes.

## An alias with classes, and an object with properties and a map (task 480, 2026-11-22)

Read from the pinned cache. The two P files are newly pinned in `test/reference/openai-python-2.53.0/reference.json`;
their content at `5e36cd3` matches the 2.54.0 copies line for line below the banner.

- A model whose union holds inline objects puts the objects' classes in its own module, before the alias. `__all__`
  lists the alias first, then the classes. The model side keeps the discriminated form
  (`P types/realtime/realtime_audio_formats.py:9-36@5e36cd3`). The params twin is the same, with `TypedDict` classes and
  a plain `Union` (`P types/realtime/realtime_audio_formats_param.py:8-35@5e36cd3`). A aliases declared models only
  (`A types/content_block.py:20-38@40155da`).
- In a params twin, an object with properties and extra keys is three statements before the class that holds it:
  - a `<Name>Typed` `TypedDict`;
  - `set_pydantic_config(<Name>Typed, {"extra": "allow"})`;
  - `<Name>: TypeAlias = Union[<Name>Typed, Dict[str, object]]`.

  The field names the alias. `__all__` lists the alias and leaves out the `Typed` class
  (`A types/tool_param.py:9,12-34@40155da`). `A types/beta/beta_tool_param.py:11-30@40155da` shows the `Typed` class,
  the alias and `__all__` the same way, but has no `set_pydantic_config` line, though the pinned spec gives both the
  same schema. When Stainless writes that line is therefore UNCONFIRMED. No pinned SDK has a `Typed` model class.
