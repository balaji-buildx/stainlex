package param_test

import (
	"encoding/json"
	"testing"

	"stainlex.invalid/runtime/packages/param"
)

// exampleParams is shaped as a generated v2 params struct: optional fields
// with omitzero, the embedded metadata, and MarshalJSON through MarshalObject.
type exampleParams struct {
	Name  param.Opt[string] `json:"name,omitzero"`
	Count param.Opt[int64]  `json:"count,omitzero"`
	Raw   json.RawMessage   `json:"raw,omitzero"`
	param.APIObject
}

func (r exampleParams) MarshalJSON() ([]byte, error) {
	type shadow exampleParams
	return param.MarshalObject(r, (*shadow)(&r))
}

func TestOptRoundTripsValueNullAndOmitted(t *testing.T) {
	cases := []struct {
		name  string
		opt   param.Opt[string]
		json  string
		valid bool
		null  bool
	}{
		{"value", param.NewOpt("a"), `"a"`, true, false},
		{"zero value", param.NewOpt(""), `""`, true, false},
		{"null", param.Null[string](), `null`, false, true},
		{"omitted", param.Opt[string]{}, `null`, false, false},
	}
	for _, c := range cases {
		encoded, err := json.Marshal(c.opt)
		if err != nil || string(encoded) != c.json {
			t.Fatalf("%s: marshal %s %v", c.name, encoded, err)
		}
		if c.opt.Valid() != c.valid || param.IsNull(c.opt) != c.null {
			t.Fatalf("%s: valid %v null %v", c.name, c.opt.Valid(), param.IsNull(c.opt))
		}
		if c.name == "omitted" {
			continue
		}
		var decoded param.Opt[string]
		if err := json.Unmarshal(encoded, &decoded); err != nil {
			t.Fatalf("%s: unmarshal %v", c.name, err)
		}
		if decoded != c.opt {
			t.Fatalf("%s: round trip %#v, want %#v", c.name, decoded, c.opt)
		}
	}
}

func TestOptOrStringAndIsOmitted(t *testing.T) {
	if got := param.NewOpt(int64(3)).Or(9); got != 3 {
		t.Fatalf("Or on a value: %d", got)
	}
	if got := param.Null[int64]().Or(9); got != 9 {
		t.Fatalf("Or on null: %d", got)
	}
	if got := param.Null[int64]().String(); got != "null" {
		t.Fatalf("String on null: %s", got)
	}
	if !param.IsOmitted(param.Opt[int64]{}) || param.IsOmitted(param.Null[int64]()) || param.IsOmitted(param.NewOpt(int64(0))) {
		t.Fatal("IsOmitted: only the unset Opt is omitted")
	}
}

func TestParamsStructSendsOnlyWhatIsSet(t *testing.T) {
	encoded, err := json.Marshal(exampleParams{Name: param.NewOpt("n"), Count: param.Null[int64]()})
	if err != nil || string(encoded) != `{"name":"n","count":null}` {
		t.Fatalf("set and null fields: %s %v", encoded, err)
	}
	encoded, err = json.Marshal(exampleParams{})
	if err != nil || string(encoded) != `{}` {
		t.Fatalf("no fields: %s %v", encoded, err)
	}
	encoded, err = json.Marshal(param.NullStruct[exampleParams]())
	if err != nil || string(encoded) != `null` {
		t.Fatalf("null struct: %s %v", encoded, err)
	}
	var override = param.Override[exampleParams](map[string]int{"other": 1})
	encoded, err = json.Marshal(override)
	if err != nil || string(encoded) != `{"other":1}` {
		t.Fatalf("override: %s %v", encoded, err)
	}
}

// MarshalJSON is called directly: encoding/json would compact its output.
func TestParamsStructKeepsARawValueUncompacted(t *testing.T) {
	encoded, err := exampleParams{Raw: json.RawMessage(`{"a": 1}`)}.MarshalJSON()
	if err != nil || string(encoded) != `{"raw":{"a": 1}}` {
		t.Fatalf("skip-compaction: %s %v", encoded, err)
	}
}

func TestParamsStructExtraFieldsSetAndOmit(t *testing.T) {
	params := exampleParams{Name: param.NewOpt("n"), Count: param.NewOpt(int64(2))}
	params.SetExtraFields(map[string]any{"a.b": true, "count": param.Omit})
	encoded, err := json.Marshal(params)
	if err != nil || string(encoded) != `{"name":"n","a.b":true}` {
		t.Fatalf("extra fields: %s %v", encoded, err)
	}
}
