package param

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"time"

	"github.com/tidwall/sjson"

	shimjson "stainlex.invalid/runtime/internal/encoding/json"
)

// EncodedAsDate is an [Opt] time sent as a date. It is not a stable API.
type EncodedAsDate Opt[time.Time]

// MarshalJSON writes the date in the "date" layout, or as the underlying
// [Opt] does when it holds no time.
func (m EncodedAsDate) MarshalJSON() ([]byte, error) {
	asOpt := Opt[time.Time](m)
	if date := asOpt.MarshalJSONWithTimeLayout("date"); len(date) > 0 {
		return date, nil
	}
	return asOpt.MarshalJSON()
}

// EscapeSJSONKey escapes the characters sjson reads as path syntax, so a key
// is set as it is written.
var EscapeSJSONKey = strings.NewReplacer(
	`\`, `\\`,
	"|", `\|`,
	"#", `\#`,
	"@", `\@`,
	"*", `\*`,
	".", `\.`,
	":", `\:`,
	"?", `\?`,
).Replace

// MarshalObject encodes a param struct through the vendored encoding/json,
// which honours `omitzero`. underlying is the struct converted to a type
// without MarshalJSON. Its API is not stable.
func MarshalObject[T ParamStruct](f T, underlying any) ([]byte, error) {
	return MarshalWithExtras(f, underlying, f.extraFields())
}

// MarshalWithExtras encodes a param struct, then sets each extra field on
// the result, or removes it when its value is [Omit]. Its API is not stable.
func MarshalWithExtras[T ParamStruct, R any](f T, underlying any, extras map[string]R) ([]byte, error) {
	if f.null() {
		return []byte("null"), nil
	}
	if len(extras) > 0 {
		return marshalExtras(underlying, extras)
	}
	if override, overridden := f.Overrides(); overridden {
		return shimjson.Marshal(override)
	}
	// The fields' own MarshalJSON output is already compact, so it is not
	// compacted again.
	return shimjson.Marshal(underlying, shimjson.WithSkipCompaction(true))
}

// marshalExtras encodes underlying and applies the extra fields to it. A key
// [Omit] names is deleted as a path, and a failed delete is ignored. The
// extra fields are applied in map order, as H applies them, so two new keys
// can come out in either order.
func marshalExtras[R any](underlying any, extras map[string]R) ([]byte, error) {
	encoded, err := shimjson.Marshal(underlying)
	if err != nil {
		return nil, err
	}
	for key, value := range extras {
		if any(value) == Omit {
			if deleted, deleteErr := sjson.DeleteBytes(encoded, key); deleteErr == nil {
				encoded = deleted
			}
			continue
		}
		if encoded, err = sjson.SetBytes(encoded, EscapeSJSONKey(key), value); err != nil {
			return nil, err
		}
	}
	return encoded, nil
}

// MarshalUnion encodes a param union as its one set variant, through the
// vendored encoding/json, which honours `omitzero`. With no variant set it
// sends the union's override, or null. Its API is not stable.
func MarshalUnion[T ParamStruct](metadata T, variants ...any) ([]byte, error) {
	var set []any
	for _, variant := range variants {
		if !IsOmitted(variant) {
			set = append(set, variant)
		}
	}
	switch len(set) {
	case 0:
		if override, overridden := metadata.Overrides(); overridden && !metadata.null() {
			return shimjson.Marshal(override)
		}
		return []byte("null"), nil
	case 1:
		return shimjson.Marshal(set[0], shimjson.WithSkipCompaction(true))
	default:
		return nil, &json.MarshalerError{
			Type: reflect.TypeFor[T](),
			Err:  fmt.Errorf("expected union to have only one present variant, got %d", len(set)),
		}
	}
}
