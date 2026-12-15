package userid

import (
	"context"

	"github.com/google/uuid"
)

const HeaderUserID = "x-user-id"

type ctxKey struct{}

func WithContext(ctx context.Context, id uuid.UUID) context.Context {
	return context.WithValue(ctx, ctxKey{}, id)
}

func FromContext(ctx context.Context) (uuid.UUID, bool) {
	id, ok := ctx.Value(ctxKey{}).(uuid.UUID)
	return id, ok
}

func MustFromContext(ctx context.Context) uuid.UUID {
	id, ok := FromContext(ctx)
	if !ok {
		panic("userid: user id not found in context; is auth middleware/interceptor registered?")
	}
	return id
}
