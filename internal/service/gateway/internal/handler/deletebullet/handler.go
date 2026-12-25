package deletebullet

import (
	"net/http"

	journalv1 "github.com/alexnesterov/hroniq/api/gen/journal/v1"
	"github.com/alexnesterov/hroniq/internal/pkg/logger"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/platform/server"
	"github.com/alexnesterov/hroniq/internal/service/gateway/pkg/respond"
)

type Handler struct {
	api journalv1.JournalServiceClient
}

func NewHandler(api journalv1.JournalServiceClient) *Handler {
	return &Handler{api: api}
}

func (h *Handler) Handle(w http.ResponseWriter, r *http.Request) {
	log := logger.FromContext(r.Context())

	req := &journalv1.DeleteBulletRequest{
		Id: r.PathValue("id"),
	}

	resp, err := h.api.DeleteBullet(r.Context(), req)
	if err != nil {
		log.Error("failed to delete bullet", "error", err)
		server.RespondGRPCError(w, err)
		return
	}

	data, err := server.MarshalProto(resp)
	if err != nil {
		log.Error("failed to marshal response", "error", err)
		respond.Error(w,
			http.StatusInternalServerError,
			http.StatusText(http.StatusInternalServerError),
		)
		return
	}

	respond.Bytes(w, http.StatusOK, data)
}

func Setup(mux *http.ServeMux, api journalv1.JournalServiceClient) {
	h := NewHandler(api)
	mux.HandleFunc("DELETE /api/bullets/{id}", h.Handle)
}
