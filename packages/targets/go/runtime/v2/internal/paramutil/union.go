package paramutil

import (
	"errors"
	"reflect"

	"stainlex.invalid/runtime/packages/param"
)

var paramUnionType = reflect.TypeFor[param.APIUnion]()

// VariantFromUnion returns the one variant set on a param union: a struct,
// or a pointer to one, that embeds [param.APIUnion]. It fails when the value
// is not such a struct, or when no variant or more than one is set.
func VariantFromUnion(u reflect.Value) (any, error) {
	if u.Kind() == reflect.Pointer {
		u = u.Elem()
	}
	if u.Kind() != reflect.Struct {
		return nil, errors.New("param: cannot extract variant from non-struct union")
	}

	embedsUnion := false
	var setFields []int
	for i := 0; i < u.NumField(); i++ {
		if declared := u.Type().Field(i); declared.Type == paramUnionType {
			embedsUnion = declared.Anonymous
		}
		if !u.Field(i).IsZero() {
			setFields = append(setFields, i)
		}
	}

	switch {
	case !embedsUnion:
		return nil, errors.New("param: cannot extract variant from non-union")
	case len(setFields) > 1:
		return nil, errors.New("param: cannot extract variant from union with multiple variants")
	case len(setFields) == 0:
		return nil, errors.New("param: cannot extract variant from union with no variants")
	}
	return u.Field(setFields[0]).Interface(), nil
}
