package server

import (
	"net/http"

	"github.com/alexnesterov/hroniq/internal/service/gateway/pkg/respond"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
)

func RespondGRPCError(w http.ResponseWriter, err error) {
	st, ok := status.FromError(err)
	if !ok {
		respond.Error(w,
			http.StatusInternalServerError,
			http.StatusText(http.StatusInternalServerError),
		)
		return
	}

	httpStatus := GRPCCodeToHTTPStatus(st.Code())
	msg := st.Message()
	if httpStatus >= http.StatusInternalServerError {
		msg = http.StatusText(httpStatus)
	}

	respond.Error(w, httpStatus, msg)
}

func MarshalProto(msg proto.Message) ([]byte, error) {
	return protojson.MarshalOptions{EmitUnpopulated: true}.Marshal(msg)
}
