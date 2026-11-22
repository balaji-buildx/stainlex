package apijson

import (
	"testing"

	"stainlex.invalid/runtime/packages/respjson"
)

// limits is shaped as a generated v2 response struct: the JSON metadata
// struct mirrors each field, with ExtraFields and the unexported raw.
type limits struct {
	Daily   int64  `json:"daily" api:"required"`
	Monthly int64  `json:"monthly"`
	Memo    string `json:"memo" api:"nullable"`
	JSON    struct {
		Daily       respjson.Field
		Monthly     respjson.Field
		Memo        respjson.Field
		ExtraFields map[string]respjson.Field
		raw         string
	} `json:"-"`
}

func (r limits) RawJSON() string { return r.JSON.raw }
func (r *limits) UnmarshalJSON(data []byte) error {
	return UnmarshalRoot(data, r)
}

func TestRespjsonFieldsRecordValidValues(t *testing.T) {
	data := `{"daily":5,"monthly":7,"memo":"m"}`
	var decoded limits
	if err := decoded.UnmarshalJSON([]byte(data)); err != nil {
		t.Fatal(err)
	}
	if decoded.Daily != 5 || decoded.Monthly != 7 || decoded.Memo != "m" {
		t.Fatalf("values %#v", decoded)
	}
	if !decoded.JSON.Daily.Valid() || decoded.JSON.Daily.Raw() != "5" || decoded.JSON.Memo.Raw() != `"m"` {
		t.Fatalf("metadata %#v", decoded.JSON)
	}
	if decoded.RawJSON() != data || len(decoded.JSON.ExtraFields) != 0 {
		t.Fatalf("raw %q extras %#v", decoded.RawJSON(), decoded.JSON.ExtraFields)
	}
}

func TestRespjsonFieldsTellNullOmittedInvalidAndExtra(t *testing.T) {
	data := `{"daily":"x","memo":null,"note":"n"}`
	var decoded limits
	if err := decoded.UnmarshalJSON([]byte(data)); err != nil {
		t.Fatal(err)
	}
	if decoded.JSON.Daily.Valid() || decoded.JSON.Daily.Raw() != `"x"` || decoded.Daily != 0 {
		t.Fatalf("invalid daily %#v %d", decoded.JSON.Daily, decoded.Daily)
	}
	if decoded.JSON.Monthly.Valid() || decoded.JSON.Monthly.Raw() != respjson.Omitted {
		t.Fatalf("omitted monthly %#v", decoded.JSON.Monthly)
	}
	if decoded.JSON.Memo.Valid() || decoded.JSON.Memo.Raw() != respjson.Null {
		t.Fatalf("null memo %#v", decoded.JSON.Memo)
	}
	// An extra field has no typed field to decode into, so it keeps its raw
	// value but is not valid.
	note, found := decoded.JSON.ExtraFields["note"]
	if !found || note.Valid() || note.Raw() != `"n"` {
		t.Fatalf("extra note %#v", decoded.JSON.ExtraFields)
	}
	if decoded.RawJSON() != data {
		t.Fatalf("raw %q", decoded.RawJSON())
	}
}
