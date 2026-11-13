package apijson

import (
	"reflect"

	"github.com/tidwall/gjson"
)

// UnionVariant is one variant of a registered union: the JSON type it is
// decoded from, the discriminator value that selects it, and its Go type.
type UnionVariant struct {
	TypeFilter         gjson.Type
	DiscriminatorValue interface{}
	Type               reflect.Type
}

// unionEntry is what the decoder knows of a union interface.
type unionEntry struct {
	discriminatorKey string
	variants         []UnionVariant
}

// unionRegistry maps each registered union interface to its variants;
// unionVariants maps each variant's type back to its union.
var (
	unionRegistry = map[reflect.Type]unionEntry{}
	unionVariants = map[reflect.Type]interface{}{}
)

// RegisterUnion records the variants of a union interface, so a decode into
// the interface picks one of them. The discriminator names the property that
// selects a variant, or is empty when there is none.
func RegisterUnion(typ reflect.Type, discriminator string, variants ...UnionVariant) {
	unionRegistry[typ] = unionEntry{discriminatorKey: discriminator, variants: variants}
	for _, variant := range variants {
		unionVariants[variant.Type] = typ
	}
}

// UnionUnmarshaler wraps a union so it decodes through [UnmarshalRoot]: Go does
// not allow an UnmarshalJSON method on an interface type itself.
type UnionUnmarshaler[T any] struct {
	Value T
}

func (c *UnionUnmarshaler[T]) UnmarshalJSON(buf []byte) error {
	return UnmarshalRoot(buf, &c.Value)
}
