---
title: Go output observed in public Stainless SDKs (v1, part 12)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897
retrieved: 2026-12-05
---

# Go output observed (v1, part 12): inline objects on v2

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[11](go-output-observed-v1-11.md). The key H (hypeman-go), the citation form and the provenance rule of part 1 apply.
Everything is paraphrased, and nothing from the repository was executed.

Task 636 part B (M7 fix round 1) writes the v2 inline objects H shows. The rule is
`ResponseTypeService.toInlineObjectType`, `ParamTypeService`'s inline-object field rule and the structs
`ResponseStructService` and `ParamStructService` write for them.

## What the pin shows

| Shape | Citation |
|---|---|
| A response field holding an inline object (a `$ref` to an unconfigured schema, or a direct object) is typed `<Owner><Field>`: `GPU InstanceGPU \`json:"gpu"\``, `Network InstanceNetwork \`json:"network"\`` | H instance.go:673, 687@8dd4897 (spec hypeman-ebac6953-openapi.yml:1033-1036, 1068-1069) |
| The inline object's struct is a response struct like a model's, documented with the field's description, declared after its owner's methods, in field order with the owner's inline enums (`InstanceGPU`, then the enum `InstanceHypervisor`, then `InstanceNetwork`) | H instance.go:786-818@8dd4897 |
| A JSON body field holding an inline object is typed `<Params><Field>`, tagged `json:"gpu,omitzero"` | H instance.go:1453, 1462@8dd4897 |
| Its struct is a params struct (`paramObj`, shadow `MarshalJSON`, `UnmarshalJSON`), documented with the field's description and "The property X is required." as a params form is, declared after the params struct's methods in field order with its inline enums | H instance.go:1485-1640@8dd4897 |
| In a JSON body, a nested inline object is named one level down, depth-first after its parent: `InstanceNewParamsNetwork`, then `InstanceNewParamsNetworkEgress`, then `InstanceNewParamsNetworkEgressEnforcement`. H's response inline objects are one level deep: `InstanceNetwork` holds no object | H instance.go:818-848, 1581, 1608, 1627@8dd4897 |
| An enum inside a body inline object is a `string` field documented `Any of …`, with an `apijson.RegisterFieldValidator` in `init()` | H instance.go:1631, 1644-1648@8dd4897 |
| A map of inline objects names its value struct in the singular: `Credentials map[string]InstanceNewParamsCredential` | H instance.go:1444, 1485@8dd4897 |

## What is written, and its basis
- Response and JSON-body inline objects, as the rows above show, with the body's nested objects depth-first.
- **UNCONFIRMED** (compositions of pinned rules, *dated 2026-12-05*; corrected in the B1 review, which found H pins
  nesting for bodies only):
  - A nested inline object inside a response inline object, named `<Owner><Field><Field>` and declared depth-first
    after its parent: the body's nesting rule (H instance.go:1581, 1608, 1627@8dd4897) composed with the response's
    one-level `<Owner><Field>` rule (H instance.go:673, 687@8dd4897).
  - An inline enum inside a response inline object, named and declared like the owner's own: H shows no enum inside
    one.

## What stays refused (F23 (M5))
- A nullable inline object (no pin).
- An enum inside a body inline object: H's `string` plus `init()` validator form is not written yet.
- A map of inline objects: the singular value-struct name has one pin and its rule is UNCONFIRMED.
- An inline object in the query string, a multipart body, or a declared model's params form, and on v1. (*Dated 2026-12-05: v1 response inline objects are written since task 636 B3-v1,
  [part 15](go-output-observed-v1-15.md).*)

## Related
- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [11](go-output-observed-v1-11.md).
- [F23](../02-spec/f23-go.md).
