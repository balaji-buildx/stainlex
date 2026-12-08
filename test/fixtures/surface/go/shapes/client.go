package demo

import "time"

// Client is the entry point.
type Client struct {
	Items   *ItemService
	Options []string
	hidden  int
}

// NewClient builds a client.
func NewClient(opts ...string) (c Client) { return Client{} }

// Execute runs a request.
func (c *Client) Execute(ctx string, retries int, _ bool) error { return nil }

// Version reads the version.
func (c Client) Version() string { return "" }

func (c *Client) internalOnly() {}

type ItemService struct{}

func (s *ItemService) Get(id, name string) (*Item, error) { return nil, nil }

type Item struct {
	ID        string            `json:"id"`
	Parent    *string           `json:"parent,omitempty"`
	Tags      []string          `json:"tags,omitzero"`
	CreatedAt time.Time         `json:"created_at"`
	Meta      map[string]string `json:"meta"`
	Base
	*Extra
	secret string
}

type Base struct{ Kind string }
type Extra struct{}

type unexported struct{}

func (u unexported) Method() {}
