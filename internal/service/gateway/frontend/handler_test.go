package frontend

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/fstest"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func testFS() fstest.MapFS {
	return fstest.MapFS{
		"index.html":              {Data: []byte("<html>index</html>")},
		"manifest.webmanifest":    {Data: []byte(`{"name":"Hroniq"}`)},
		"icon-192.png":            {Data: []byte("png")},
		"assets/index-abc123.js":  {Data: []byte("console.log(1)")},
		"assets/index-abc123.css": {Data: []byte("body{}")},
		"sw.js":                   {Data: []byte("self.addEventListener('fetch', () => {})")},
	}
}

func TestHandlerCacheHeaders(t *testing.T) {
	h := newHandler(testFS())

	tests := []struct {
		name            string
		path            string
		wantStatus      int
		wantCache       string
		wantETag        bool
		wantContentType string
	}{
		{name: "hashed asset", path: "/assets/index-abc123.js", wantStatus: http.StatusOK, wantCache: cacheImmutable},
		{name: "root", path: "/", wantStatus: http.StatusOK, wantCache: cacheRevalidate, wantETag: true},
		{name: "spa fallback", path: "/settings", wantStatus: http.StatusOK, wantCache: cacheRevalidate, wantETag: true},
		{name: "manifest", path: "/manifest.webmanifest", wantStatus: http.StatusOK, wantCache: cacheRevalidate, wantETag: true, wantContentType: "application/manifest+json"},
		{name: "icon", path: "/icon-192.png", wantStatus: http.StatusOK, wantCache: cacheRevalidate, wantETag: true},
		{name: "service worker", path: "/sw.js", wantStatus: http.StatusOK, wantCache: cacheRevalidate, wantETag: true},
		{name: "assets dir", path: "/assets/", wantStatus: http.StatusNotFound},
		{name: "assets dir without slash", path: "/assets", wantStatus: http.StatusNotFound},
		// http.ServeFileFS снимает Cache-Control и ETag с ответов об ошибке.
		{name: "missing asset", path: "/assets/missing.js", wantStatus: http.StatusNotFound},
		{name: "missing file", path: "/missing.js", wantStatus: http.StatusNotFound},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tt.path, nil))

			require.Equal(t, tt.wantStatus, rec.Code)
			assert.Equal(t, tt.wantCache, rec.Header().Get("Cache-Control"))
			if tt.wantContentType != "" {
				assert.Equal(t, tt.wantContentType, rec.Header().Get("Content-Type"))
			}
			etag := rec.Header().Get("ETag")
			if tt.wantETag {
				assert.NotEmpty(t, etag)
			} else {
				assert.Empty(t, etag)
			}
		})
	}
}

func TestHandlerSPAFallbackServesIndex(t *testing.T) {
	h := newHandler(testFS())

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/settings", nil))

	require.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "<html>index</html>", rec.Body.String())
}

func TestHandlerRevalidatesIndexWithETag(t *testing.T) {
	h := newHandler(testFS())

	first := httptest.NewRecorder()
	h.ServeHTTP(first, httptest.NewRequest(http.MethodGet, "/", nil))
	etag := first.Header().Get("ETag")
	require.NotEmpty(t, etag)

	tests := []struct {
		name string
		path string
	}{
		{name: "root", path: "/"},
		{name: "spa fallback", path: "/settings"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tt.path, nil)
			req.Header.Set("If-None-Match", etag)
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)

			require.Equal(t, http.StatusNotModified, rec.Code)
			assert.Equal(t, cacheRevalidate, rec.Header().Get("Cache-Control"))
			assert.Empty(t, rec.Body.String())
		})
	}
}
