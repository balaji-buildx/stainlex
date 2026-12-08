package apijson

import (
	"reflect"

	"github.com/tidwall/gjson"
)

// UnionVariant is one variant of a registered union: the JSON type it is
// decoded from, the discriminator value that selects it, and its Go type.
type UnionVariant struct {
	TypeFilter         gjson.Type
	DiscriminatorValue any
	Type               reflect.Type
}

// unionEntry is what the decoder knows of a union.
type unionEntry struct {
	discriminatorKey string
	variants         []UnionVariant
}

// unionRegistry maps each registered union to its variants; unionVariants
// maps each variant's type back to its union.
var (
	unionRegistry = map[reflect.Type]unionEntry{}
	unionVariants = map[reflect.Type]any{}
)

// Discriminator is the variant T of a union, chosen when the JSON object's
// discriminator property holds value.
func Discriminator[T any](value any) UnionVariant {
	return UnionVariant{TypeFilter: gjson.JSON, DiscriminatorValue: value, Type: reflect.TypeFor[T]()}
}

// RegisterUnion records the variants of the union T, so a decode into T picks
// one of them. The discriminator names the property that selects a variant,
// or is empty when there is none.
func RegisterUnion[T any](discriminator string, variants ...UnionVariant) {
	union := reflect.TypeFor[T]()
	unionRegistry[union] = unionEntry{discriminatorKey: discriminator, variants: variants}
	for _, variant := range variants {
		unionVariants[variant.Type] = union
	}
}

// UnionUnmarshaler wraps a union so it decodes through [UnmarshalRoot]: Go
// does not allow an UnmarshalJSON method on an interface type itself.
type UnionUnmarshaler[T any] struct {
	Value T
}

func (c *UnionUnmarshaler[T]) UnmarshalJSON(buf []byte) error {
	return UnmarshalRoot(buf, &c.Value)
}
