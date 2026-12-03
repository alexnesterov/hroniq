package deletebullet

import (
	"log/slog"
	"net/http"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/pkg/respond"
)

type Handler struct {
	api    journalv1.JournalServiceClient
	logger *slog.Logger
}

func NewHandler(api journalv1.JournalServiceClient, logger *slog.Logger) *Handler {
	return &Handler{api: api, logger: logger}
}

func (h *Handler) Handle(w http.ResponseWriter, r *http.Request) {
	respond.Bytes(w, http.StatusMethodNotAllowed, []byte(http.StatusText(http.StatusMethodNotAllowed)))
}

func Setup(mux *http.ServeMux, api journalv1.JournalServiceClient, logger *slog.Logger) {
	h := NewHandler(api, logger)
	mux.HandleFunc("DELETE /api/bullets/{id}", h.Handle)
}
