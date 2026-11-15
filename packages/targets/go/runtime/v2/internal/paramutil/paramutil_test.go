package paramutil

import (
	"reflect"
	"testing"

	"stainlex.invalid/runtime/packages/param"
	"stainlex.invalid/runtime/packages/respjson"
)

type nameUnion struct {
	OfString param.Opt[string]
	OfInt    param.Opt[int64]
	param.APIUnion
}

func TestAddrIfPresentAndToOpt(t *testing.T) {
	if got := AddrIfPresent(param.NewOpt("a")); got == nil || *got != "a" {
		t.Fatalf("present %v", got)
	}
	if AddrIfPresent(param.Null[string]()) != nil || AddrIfPresent(param.Opt[string]{}) != nil {
		t.Fatal("null and omitted give nil")
	}
	if got := ToOpt("v", respjson.NewField(`"v"`)); !got.Valid() || got.Value != "v" {
		t.Fatalf("valid %#v", got)
	}
	if got := ToOpt("", respjson.NewField("null")); !param.IsNull(got) {
		t.Fatalf("null %#v", got)
	}
	if got := ToOpt("", respjson.Field{}); !param.IsOmitted(got) {
		t.Fatalf("omitted %#v", got)
	}
}

func TestVariantFromUnion(t *testing.T) {
	variant, err := VariantFromUnion(reflect.ValueOf(&nameUnion{OfInt: param.NewOpt(int64(4))}))
	if err != nil || variant.(param.Opt[int64]).Value != 4 {
		t.Fatalf("one variant %v %v", variant, err)
	}
	messages := map[string]reflect.Value{
		"param: cannot extract variant from non-struct union":             reflect.ValueOf("x"),
		"param: cannot extract variant from non-union":                    reflect.ValueOf(struct{ A int }{1}),
		"param: cannot extract variant from union with no variants":       reflect.ValueOf(nameUnion{}),
		"param: cannot extract variant from union with multiple variants": reflect.ValueOf(nameUnion{OfString: param.NewOpt("s"), OfInt: param.NewOpt(int64(1))}),
	}
	for message, value := range messages {
		if _, err := VariantFromUnion(value); err == nil || err.Error() != message {
			t.Fatalf("want %q, got %v", message, err)
		}
	}
}
