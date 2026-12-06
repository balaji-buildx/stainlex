---
title: Go output observed in public Stainless SDKs (v1, part 19)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897
  - https://github.com/knocklabs/knock-go/tree/4b86a0d
  - https://github.com/OneBusAway/go-sdk/tree/f279718
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704
retrieved: 2026-12-05
---

# Go output observed (v1, part 19): the README sections and the `api.md` form

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[17](go-output-observed-v1-17.md). The keys H (hypeman-go), K (knock-go), O (OneBusAway), L (lithic-go) and A
(anthropic-sdk-go), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing
from the repositories was executed. The sources were read in stainlex's pinned reference cache
(`test/reference/.cache`).

Task 467 (M5b) writes the shapes below. The part number 19 leaves 18 to the naming and params lane.

## 1. README sections

K and O are the v1 template and H the v2 one. A's README is customised (78 lines) and is not a template.

| Shape | Citation |
|---|---|
| Order: title, Installation, Requirements, Usage, Request fields, Response objects, RequestOptions, Pagination, Errors, Timeouts, File uploads, Retries, raw response data, custom requests, Middleware, Semantic versioning, Contributing | K README.md:1-399@4b86a0d; O README.md:1-355@f279718 |
| v2 adds `### Request unions` after Request fields and `### Response Unions` after Response objects | H README.md:128,219@8dd4897 (absent in K and O) |
| Pagination, File uploads and the custom-requests sections are written even by an SDK with no paged list or upload, with their prose and no example | O README.md:158-165, 209-220@f279718 |
| The text of Request fields, Response objects, File uploads and the undocumented-params block differs by surface (`param.Field[T]` and `F(...)` against `param.Opt[T]` and struct literals; `FileParam` against `File`; `interface{}` against `any`) | K README.md:74-143, 245-256, 328-341@4b86a0d; H README.md:70-257, 334-363, 427-440@8dd4897 |
| The other sections read alike in K and H | K README.md:168-243, 258-300, 351-397@4b86a0d; H README.md:283-332, 365-400, 450-485@8dd4897 |
| The README names the module and the package: `// imported as <package>`, `*<package>.Error`, the pkg.go.dev badge and options link | K README.md:3,16,205@4b86a0d; O README.md:3,16,170@f279718 |
| The Go floor reads `This library requires Go 1.22+.` in H and O, and `1.18+` in K, whose `go.mod` says 1.21 | H README.md:40@8dd4897; O README.md:34@f279718; K README.md:34@4b86a0d |
| The feedback link is `https://www.<module path>/issues`, for a module on github.com | K README.md:396@4b86a0d |
| Sections that call one of the SDK's own methods pick it by a rule no pin states: K uses `Users.Get`, O `CurrentTime.Get`, H `Health.Check` | K README.md:56,212,237@4b86a0d; O README.md:55,177,202@f279718; H README.md:61,271@8dd4897 |

Written: every row above, with `{package}`, the module path and the `go` directive substituted
(`GoReadmeService`, over `goSharedReadmeText`, `goV1ReadmeText` and `goV2ReadmeText`).

Not written, and so UNCONFIRMED:
- **A code block that calls a method of the SDK**, and the Usage program: the method and its params literal come from
  the rule in the last row. The prose is reworded where it pointed at the block (no trailing colon, no "for example"). One `Unsupported/ReadmeBlockOmitted` Note names the sections: Usage, RequestOptions, Pagination, Errors, Timeouts, Retries and Accessing raw response data (K README.md:36,145,168,202,226,258,280@4b86a0d).
- **The `go get -u '<module>@v<version>'` pin**: the SDK model has no version (K README.md:25-29@4b86a0d).
- **The Contributing section**: it links a `CONTRIBUTING.md` this target does not write yet (K README.md:399-401@4b86a0d).
- **H's Development section** and the `option.WithDebugLog` sentence: K and O lack both, so whether either is v2 or
  H-only is not shown (H README.md:279, 498-515@8dd4897).
- **H's `:mango:` line**, which is H's own.
- **The README's Go floor when `go_language_version` is set**: no pin sets it.

## 2. `api.md`

| Shape | Citation |
|---|---|
| No `# <Client>` title: the file starts at its first group | K api.md:1@4b86a0d; H api.md:1@8dd4897; O api.md:1@f279718; A api.md:1@80df704 |
| A group is `# <Resource>`, then `Params Types:`, `Response Types:` and `Methods:`, each present only when it has entries; a sub-resource is one heading deeper | K api.md:12-28@4b86a0d (`# Recipients` at 12, `Params Types:` 14, `Response Types:` 19, `## Subscriptions` 24 with `Response Types:` alone at 26); H api.md:9-17,85-90@8dd4897 (`# Health` with `Response Types:` and `Methods:`; `## AutoStandby` with `Methods:` alone at 87) |
| A type is `<package>.<Name>`, the package and the name each a pkg.go.dev link | K api.md:5@4b86a0d |
| An object model is listed as `<Name>` under Response Types and `<Name>Param` under Params Types; a union model as `<Name>Union` and, on v1, `<Name>UnionParam` | K api.md:5,21@4b86a0d (`ConditionParam`; `Recipient`); K api.md:16-17,22@4b86a0d (`RecipientReferenceUnionParam`, `RecipientRequestUnionParam`; `RecipientReferenceUnion`) |
| An enum model used on both sides is listed on both | L api.md Cards: `SpendLimitDuration` under both lists@008aeaf |
| The lists follow model order, then each method's own response struct | L api.md Cards: `CardProvisionResponse` and `CardWebProvisionResponse` last@008aeaf |
| A method is `client.<Resource>.<Method>(ctx context.Context, <path args> string, <params>) (*<Result>, error)`, titled by the verb and path, the method linking to `<Service>.<Method>` | H api.md:17@8dd4897; O api.md:24@f279718 |
| The params argument is `body` for a body and `query` for a query on K and O; A names a query-only GET's `params`, and H a raw body's companion `params` | K api.md:79-80@4b86a0d; A api.md:240@80df704; H api.md:144@8dd4897 |
| A method with no result is a bare `error`, with no parentheses | H api.md:29@8dd4897 |
| A list result is `\*[]<package>.<Name>`; a page is `\*pagination.<Page>[<package>.<Item>]`, the page in `packages/pagination` | H api.md:28@8dd4897; L api.md:40@008aeaf |
| A raw response is `\*http.Response`, unlinked; a raw body is `body io.Reader`, linked to the builtin page's `io.Reader` anchor | A api.md:532@80df704; H api.md:144@8dd4897 |
| `<Method>Streaming` has no entry | A api.md: no `Streaming`@80df704 |

Written: the rows above (`GoApiMdService`). Every name comes from the writer's own naming and result services, so
an entry names what the SDK declares.

Not written, and so UNCONFIRMED:
- **The `$shared` group**: its form differs by pin, `# Shared` with both labels in K, `# Shared Response Types` in O,
  and `# Shared Params Types` beside `# Shared Response Types` in H and A.
- **A stream-only method's entry**: it is written as its `<Method>Streaming` twin alone, which no pin lists.
- **K's value result** (`(knock.User, error)`): K's vintage returns a value, the writer's v1 returns a pointer as O does.
