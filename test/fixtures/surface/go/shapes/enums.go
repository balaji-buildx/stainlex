package demo

type Color string

const (
	ColorRed  Color = "red"
	ColorBlue Color = "blue"
)

type Level int

const (
	LevelLow Level = iota
	LevelMid
	LevelHigh
)

const Version = "1.0"

var ErrNone error

var Default = Item{}

type Alias = Item

type Handler func(a int, b ...string) (string, error)

type List[T any] []T

func Map[T, U any](xs []T, f func(T) U) []U { return nil }
