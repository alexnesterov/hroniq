package createbullet

import (
	"io"
	"net/http"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"github.com/alexnesterov/rapidlog-api/internal/pkg/logger"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/pkg/respond"
	"google.golang.org/protobuf/encoding/protojson"
)

type Handler struct {
	api journalv1.JournalServiceClient
}

func NewHandler(api journalv1.JournalServiceClient) *Handler {
	return &Handler{api: api}
}

func (h *Handler) Handle(w http.ResponseWriter, r *http.Request) {
	log := logger.FromContext(r.Context())

	bodyBytes, err := io.ReadAll(r.Body)
	if err != nil {
		log.Error("failed to read request body", "error", err)
		respond.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	var req journalv1.CreateBulletRequest
	if err := protojson.Unmarshal(bodyBytes, &req); err != nil {
		log.Error("failed to unmarshal request body", "error", err)
		respond.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	resp, err := h.api.CreateBullet(r.Context(), &req)
	if err != nil {
		log.Error("failed to create bullet", "error", err)
		respond.Error(w,
			http.StatusInternalServerError,
			http.StatusText(http.StatusInternalServerError),
		)
		return
	}

	data, err := protojson.Marshal(resp)
	if err != nil {
		log.Error("failed to marshal response", "error", err)
		respond.Error(w, http.StatusInternalServerError, http.StatusText(http.StatusInternalServerError))
		return
	}

	respond.Bytes(w, http.StatusCreated, data)
}

func Setup(mux *http.ServeMux, api journalv1.JournalServiceClient) {
	h := NewHandler(api)
	mux.HandleFunc("POST /api/bullets", h.Handle)
}
