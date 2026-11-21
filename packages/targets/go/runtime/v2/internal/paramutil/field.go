package paramutil

import (
	"stainlex.invalid/runtime/packages/param"
	"stainlex.invalid/runtime/packages/respjson"
)

// AddrIfPresent points at the value an option holds. An omitted or null
// option gives nil.
func AddrIfPresent[T comparable](v param.Opt[T]) *T {
	if !v.Valid() {
		return nil
	}
	value := v.Value
	return &value
}

// ToOpt turns a decoded response value and its metadata into an option: set
// when the field was valid, null when the API sent null, omitted otherwise.
func ToOpt[T comparable](v T, meta respjson.Field) param.Opt[T] {
	switch {
	case meta.Valid():
		return param.NewOpt(v)
	case meta.Raw() == respjson.Null:
		return param.Null[T]()
	default:
		return param.Opt[T]{}
	}
}

// Valid reports whether a param struct will be sent as a value: neither
// omitted nor null. A struct made with [param.Override] counts as set.
func Valid(v param.ParamStruct) bool {
	if override, overridden := v.Overrides(); overridden {
		return override != nil
	}
	return !param.IsNull(v) && !param.IsOmitted(v)
}
