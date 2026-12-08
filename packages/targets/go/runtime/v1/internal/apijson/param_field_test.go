package apijson

import (
	"reflect"
	"testing"

	"github.com/tidwall/gjson"

	"stainlex.invalid/runtime/internal/param"
)

type roundTripParams struct {
	Value   param.Field[string]  `json:"value"`
	Null    param.Field[int64]   `json:"null"`
	Raw     param.Field[int64]   `json:"raw"`
	Omitted param.Field[float64] `json:"omitted"`
	Zero    param.Field[bool]    `json:"zero"`
}

type roundTripResponse struct {
	Value   string  `json:"value"`
	Null    int64   `json:"null"`
	Raw     float64 `json:"raw"`
	Omitted float64 `json:"omitted"`
	Zero    bool    `json:"zero"`
	JSON    roundTripResponseJSON
}

type roundTripResponseJSON struct {
	Value       Field
	Null        Field
	Raw         Field
	Omitted     Field
	Zero        Field
	raw         string
	ExtraFields map[string]Field
}

func TestParamFieldRoundTripsNullRawAndValue(t *testing.T) {
	params := roundTripParams{
		Value: param.Field[string]{Present: true, Value: "a<b"},
		Null:  param.Field[int64]{Present: true, Null: true},
		Raw:   param.Field[int64]{Present: true, Raw: 0.5},
		Zero:  param.Field[bool]{Present: true},
	}

	encoded, err := Marshal(params)
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	const want = `{"null":null,"raw":0.5,"value":"a\u003cb","zero":false}`
	if string(encoded) != want {
		t.Fatalf("Marshal = %s, want %s", encoded, want)
	}

	var decoded roundTripResponse
	if err := Unmarshal(encoded, &decoded); err != nil {
		t.Fatalf("Unmarshal: %v", err)
	}
	if decoded.Value != "a<b" || decoded.Raw != 0.5 || decoded.Zero {
		t.Fatalf("decoded values = %+v", decoded)
	}
	if decoded.JSON.raw != want {
		t.Fatalf("raw JSON = %q", decoded.JSON.raw)
	}
	checks := []struct {
		name    string
		field   Field
		null    bool
		missing bool
		raw     string
	}{
		{"value", decoded.JSON.Value, false, false, `"a\u003cb"`},
		{"null", decoded.JSON.Null, true, false, "null"},
		{"raw", decoded.JSON.Raw, false, false, "0.5"},
		{"omitted", decoded.JSON.Omitted, true, true, ""},
		{"zero", decoded.JSON.Zero, false, false, "false"},
	}
	for _, check := range checks {
		if check.field.IsNull() != check.null || check.field.IsMissing() != check.missing || check.field.IsInvalid() || check.field.Raw() != check.raw {
			t.Errorf("%s: metadata %+v", check.name, check.field)
		}
	}
}

func TestParamFieldRawOverridesTheDeclaredType(t *testing.T) {
	encoded, err := Marshal(struct {
		Count param.Field[int64] `json:"count"`
	}{Count: param.Field[int64]{Present: true, Value: 3, Raw: "three"}})
	if err != nil || string(encoded) != `{"count":"three"}` {
		t.Fatalf("Marshal = %s, %v", encoded, err)
	}
}

func TestEscapeSJSONKeySetsAKeyWithPathCharactersLiterally(t *testing.T) {
	encoded, err := Marshal(map[string]int64{"a.b": 1, "c*": 2})
	if err != nil || string(encoded) != `{"a.b":1,"c*":2}` {
		t.Fatalf("Marshal = %s, %v", encoded, err)
	}
}

func TestUnionPicksTheDiscriminatedVariant(t *testing.T) {
	decoded := struct {
		Pet roundTripUnion `json:"pet"`
	}{}
	if err := Unmarshal([]byte(`{"pet":{"kind":"dog","name":"Rex"}}`), &decoded); err != nil {
		t.Fatalf("Unmarshal: %v", err)
	}
	dog, ok := decoded.Pet.(roundTripDog)
	if !ok || dog.Name != "Rex" {
		t.Fatalf("Pet = %#v", decoded.Pet)
	}
}

type roundTripUnion interface{ implementsRoundTripUnion() }

type roundTripDog struct {
	Kind string `json:"kind"`
	Name string `json:"name"`
}

type roundTripCat struct {
	Kind  string `json:"kind"`
	Lives int64  `json:"lives"`
}

func (roundTripDog) implementsRoundTripUnion() {}
func (roundTripCat) implementsRoundTripUnion() {}

func init() {
	RegisterUnion(
		reflect.TypeOf((*roundTripUnion)(nil)).Elem(),
		"kind",
		UnionVariant{TypeFilter: gjson.JSON, DiscriminatorValue: "cat", Type: reflect.TypeOf(roundTripCat{})},
		UnionVariant{TypeFilter: gjson.JSON, DiscriminatorValue: "dog", Type: reflect.TypeOf(roundTripDog{})},
	)
}
