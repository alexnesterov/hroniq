package middleware

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/alexnesterov/hroniq/internal/pkg/logger"
)

func Logging(base *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ctx := r.Context()

			log := base
			log = log.With(
				slog.String("method", r.Method),
				slog.String("path", r.URL.Path),
			)

			ctx = logger.WithContext(ctx, log)

			log.Info("http request started")
			next.ServeHTTP(w, r.WithContext(ctx))
			log.Info("http request completed", slog.Duration("took", time.Since(start)))
		})
	}
}
