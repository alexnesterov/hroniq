// Пакет web отдаёт собранный фронтенд, встроенный в бинарник API.
package frontend

import (
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"strings"
)

//go:embed dist
var dist embed.FS

func init() {
	// Go не знает MIME для манифеста PWA; без этого .webmanifest отдался бы как text/plain.
	_ = mime.AddExtensionType(".webmanifest", "application/manifest+json")
}

const (
	// Vite добавляет хэш в имена файлов из assets/, поэтому обновлённый файл получает новое имя.
	cacheImmutable = "public, max-age=31536000, immutable"
	// Файлы без хэша в имени (index.html, манифест, иконки) браузер перепроверяет на каждом запросе.
	cacheRevalidate = "no-cache"
)

func Handler() http.Handler {
	fsys, _ := fs.Sub(dist, "dist")
	return newHandler(fsys)
}

func newHandler(fsys fs.FS) http.Handler {
	files := http.FileServerFS(fsys)
	etags := collectETags(fsys)

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		info, err := fs.Stat(fsys, name)

		// Неизвестный путь без расширения — маршрут SPA, отдаём index.html.
		if name != "" && path.Ext(name) == "" && err != nil {
			setRevalidateHeaders(w, etags["index.html"])
			http.ServeFileFS(w, r, fsys, "index.html")
			return
		}

		// index.html есть только у корня; листинг каталогов не отдаём.
		if err == nil && info.IsDir() && name != "" {
			http.NotFound(w, r)
			return
		}

		if err == nil && info.Mode().IsRegular() && strings.HasPrefix(name, "assets/") {
			w.Header().Set("Cache-Control", cacheImmutable)
		} else {
			// Корень "/" FileServer отдаёт как index.html.
			etagName := name
			if etagName == "" {
				etagName = "index.html"
			}
			setRevalidateHeaders(w, etags[etagName])
		}

		files.ServeHTTP(w, r)
	})
}

func setRevalidateHeaders(w http.ResponseWriter, etag string) {
	w.Header().Set("Cache-Control", cacheRevalidate)
	if etag != "" {
		w.Header().Set("ETag", etag)
	}
}

// collectETags считает ETag для файлов без хэша в имени,
// чтобы перепроверка ответа с Cache-Control: no-cache возвращала 304 вместо полного тела.
// У встроенных файлов нулевой ModTime, поэтому net/http не ставит Last-Modified.
func collectETags(fsys fs.FS) map[string]string {
	etags := make(map[string]string)
	_ = fs.WalkDir(fsys, ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil || !d.Type().IsRegular() || strings.HasPrefix(name, "assets/") {
			return nil
		}
		data, err := fs.ReadFile(fsys, name)
		if err != nil {
			return nil
		}
		sum := sha256.Sum256(data)
		etags[name] = `"` + hex.EncodeToString(sum[:]) + `"`
		return nil
	})
	return etags
}
