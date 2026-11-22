package param

import "stainlex.invalid/runtime/internal/encoding/json/sentinel"

// NullMap returns an empty map that [MarshalObject] and [MarshalUnion] send as
// null. Every call for one map type returns the same map, so it must not be
// changed.
func NullMap[MapT ~map[string]T, T any]() MapT {
	return sentinel.NewNullSentinel(func() MapT { return make(MapT, 1) })
}

// NullSlice returns an empty slice that [MarshalObject] and [MarshalUnion]
// send as null. Every call for one slice type returns the same slice, so it
// must not be changed.
func NullSlice[SliceT ~[]T, T any]() SliceT {
	return sentinel.NewNullSentinel(func() SliceT { return make(SliceT, 0, 1) })
}
