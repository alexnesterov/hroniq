package listbullets

import (
	"net/http"

	journalv1 "github.com/alexnesterov/hroniq/api/gen/journal/v1"
	"github.com/alexnesterov/hroniq/internal/pkg/logger"
	"github.com/alexnesterov/hroniq/internal/service/gateway/pkg/respond"
	"google.golang.org/protobuf/encoding/protojson"
)

type Handler struct {
	api journalv1.JournalServiceClient
}

func NewHandler(api journalv1.JournalServiceClient) *Handler {
	return &Handler{api: api}
}

func Setup(mux *http.ServeMux, api journalv1.JournalServiceClient) {
	h := NewHandler(api)
	mux.HandleFunc("GET /api/bullets", h.Handle)
}

func (h *Handler) Handle(w http.ResponseWriter, r *http.Request) {
	log := logger.FromContext(r.Context())

	resp, err := h.api.ListBullets(r.Context(), &journalv1.ListBulletsRequest{})
	if err != nil {
		log.Error("failed to list bullets", "error", err)
		respond.Error(w,
			http.StatusInternalServerError,
			http.StatusText(http.StatusInternalServerError),
		)
		return
	}

	marshaler := protojson.MarshalOptions{
		EmitUnpopulated: true,
	}

	data, err := marshaler.Marshal(resp)
	if err != nil {
		log.Error("failed to marshal response", "error", err)
		respond.Error(w, http.StatusInternalServerError, http.StatusText(http.StatusInternalServerError))
		return
	}

	respond.Bytes(w, http.StatusOK, data)
}
