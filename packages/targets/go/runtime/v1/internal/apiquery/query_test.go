package apiquery

import (
	"testing"

	"stainlex.invalid/runtime/internal/param"
)

type listParams struct {
	IDs    param.Field[[]string]    `query:"ids"`
	Limit  param.Field[int64]       `query:"limit"`
	Cursor param.Field[string]      `query:"cursor"`
	Filter param.Field[queryFilter] `query:"filter"`
}

type queryFilter struct {
	Status param.Field[string] `query:"status"`
}

func TestMarshalWritesTheIndicesArrayFormatAndLeavesOutNull(t *testing.T) {
	params := listParams{
		IDs:    param.Field[[]string]{Present: true, Value: []string{"a", "b"}},
		Limit:  param.Field[int64]{Present: true, Null: true},
		Filter: param.Field[queryFilter]{Present: true, Value: queryFilter{Status: param.Field[string]{Present: true, Value: "open"}}},
	}

	query := MarshalWithSettings(params, QuerySettings{ArrayFormat: ArrayQueryFormatIndices})

	const want = "filter%5Bstatus%5D=open&ids%5B0%5D=a&ids%5B1%5D=b"
	if encoded := query.Encode(); encoded != want {
		t.Fatalf("Encode = %s, want %s", encoded, want)
	}
}

func TestMarshalJoinsACommaArrayAndNestsWithDots(t *testing.T) {
	params := listParams{
		IDs:    param.Field[[]string]{Present: true, Value: []string{"a", "b"}},
		Filter: param.Field[queryFilter]{Present: true, Value: queryFilter{Status: param.Field[string]{Present: true, Raw: 2}}},
	}

	query := MarshalWithSettings(params, QuerySettings{NestedFormat: NestedQueryFormatDots})

	if got := query.Get("ids"); got != "a,b" {
		t.Errorf("ids = %q", got)
	}
	if got := query.Get("filter.status"); got != "2" {
		t.Errorf("filter.status = %q", got)
	}
}
