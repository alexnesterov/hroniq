package deletebullet

import (
	"net/http"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"github.com/alexnesterov/rapidlog-api/internal/pkg/logger"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/platform/server"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/pkg/respond"
	"google.golang.org/grpc/status"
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

	req := &journalv1.DeleteBulletRequest{
		Id: r.PathValue("id"),
	}

	resp, err := h.api.DeleteBullet(r.Context(), req)
	if err != nil {
		log.Error("failed to delete bullet", "error", err)
		st, ok := status.FromError(err)
		if !ok {
			respond.Error(w,
				http.StatusInternalServerError,
				http.StatusText(http.StatusInternalServerError),
			)
			return
		}
		httpStatus := server.GRPCCodeToHTTPStatus(st.Code())
		msg := st.Message()
		if httpStatus >= 500 {
			msg = http.StatusText(httpStatus)
		}
		respond.Error(w, httpStatus, msg)
		return
	}

	data, err := protojson.Marshal(resp)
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
