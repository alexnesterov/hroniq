package userctx

import (
	"context"

	"github.com/google/uuid"
)

const MetadataUserIDKey = "x-user-id"

type ctxUserIDKey struct{}

var userIDKey ctxUserIDKey

func WithUserID(ctx context.Context, id uuid.UUID) context.Context {
	return context.WithValue(ctx, userIDKey, id)
}

func UserIDFromContext(ctx context.Context) (uuid.UUID, bool) {
	userID, ok := ctx.Value(userIDKey).(uuid.UUID)
	return userID, ok
}

func MustUserIDFromContext(ctx context.Context) uuid.UUID {
	id, ok := UserIDFromContext(ctx)
	if !ok {
		panic("userctx: user id not found in context; is auth middleware/interceptor registered?")
	}
	return id
}
