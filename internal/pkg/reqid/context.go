package reqid

import (
	"context"

	"github.com/google/uuid"
)

const HeaderRequestID = "x-request-id"

type ctxKey struct{}

func WithContext(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, ctxKey{}, id)
}

func FromContext(ctx context.Context) (string, bool) {
	id, ok := ctx.Value(ctxKey{}).(string)
	return id, ok && id != ""
}

func New() string {
	return uuid.NewString()
}
