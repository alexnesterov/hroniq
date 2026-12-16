package middleware

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/alexnesterov/hroniq/internal/pkg/logger"
	"github.com/alexnesterov/hroniq/internal/pkg/reqmeta"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/platform/kratos"
	"github.com/alexnesterov/hroniq/internal/service/gateway/pkg/respond"
	"github.com/google/uuid"
)

// SessionResolver проверяет сессию Kratos по cookie браузера или токену API-клиента.
type SessionResolver interface {
	Whoami(ctx context.Context, cookie, sessionToken string) (uuid.UUID, error)
}

// Auth пускает дальше только запросы с действующей сессией Kratos и кладёт ID её identity
// в контекст как user_id. Без сессии — 401, недоступный Kratos — 500.
func Auth(resolver SessionResolver) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			log := logger.FromContext(r.Context())

			userID, err := resolver.Whoami(r.Context(), r.Header.Get("Cookie"), r.Header.Get("X-Session-Token"))
			if errors.Is(err, kratos.ErrUnauthenticated) {
				log.Error("failed to authenticate", "error", err)
				respond.Error(w, http.StatusUnauthorized, http.StatusText(http.StatusUnauthorized))
				return
			}
			if err != nil {
				log.Error("failed to resolve kratos session", "error", err)
				respond.Error(w, http.StatusInternalServerError, http.StatusText(http.StatusInternalServerError))
				return
			}

			ctx := r.Context()
			reqmeta.SetUserID(ctx, userID)
			ctx = logger.WithContext(ctx, log.With(slog.String("user_id", userID.String())))

			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}
