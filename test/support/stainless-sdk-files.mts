import type { IStainlessSdkFiles } from './interfaces/i-stainless-sdk-files.js';
import type { StainlessTestSdk } from './interfaces/stainless-test-sdk.js';

/**
 * The scripted Go SDK's client: one method per request, each sent with the standard library to the
 * client's base URL. A scripted shape, not a Stainless template: it has no dependency, so it builds
 * and tests offline (the parity runner's Go suite, M7 task 631).
 */
export const goSdkClient = `package sdk

import (
	"net/http"
	"strings"
)

// Client sends requests to BaseURL.
type Client struct{ BaseURL string }

func (c *Client) send(method string, path string, body string) error {
	req, err := http.NewRequest(method, c.BaseURL+path, strings.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	return res.Body.Close()
}

// Create creates a record.
func (c *Client) Create() error { return c.send("POST", "/v1/records", "{}") }

// Delete deletes a record.
func (c *Client) Delete() error { return c.send("DELETE", "/v1/records/1", "{}") }
`;

/**
 * The scripted Go SDK's tests: one per method, against the origin the parity runner's recording
 * proxy names in `TEST_API_BASE_URL`, so every test sends a request.
 */
const goSdkTests = `package sdk

import (
	"os"
	"testing"
)

func client() *Client { return &Client{BaseURL: os.Getenv("TEST_API_BASE_URL")} }

func TestCreate(t *testing.T) {
	if err := client().Create(); err != nil {
		t.Fatal(err)
	}
}

func TestDelete(t *testing.T) {
	if err := client().Delete(); err != nil {
		t.Fatal(err)
	}
}
`;

/**
 * Each test SDK's files. TypeScript keeps the builder's original files byte for byte; Go adds a
 * module, a client, its tests and a CI workflow, all scripted (no template is claimed).
 */
export const stainlessSdkFiles: Readonly<Record<StainlessTestSdk, IStainlessSdkFiles>> = {
  typescript: {
    releaseType: 'node',
    revisionPath: 'src/client.ts',
    renderRevision: (index) => `export const revision = ${String(index)};\n`,
    surfaceFiles: [['README.md', '# SDK\n']],
  },
  go: {
    releaseType: 'go',
    revisionPath: 'revision.go',
    renderRevision: (index) => `package sdk\n\nconst revision = ${String(index)}\n`,
    surfaceFiles: [
      ['README.md', '# SDK\n'],
      ['go.mod', 'module example.com/sdk\n\ngo 1.22\n'],
      ['client.go', goSdkClient],
      ['client_test.go', goSdkTests],
      [
        '.github/workflows/ci.yml',
        'name: CI\non: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n',
      ],
    ],
  },
};
