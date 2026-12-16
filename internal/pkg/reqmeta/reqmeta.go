package reqmeta

import (
	"context"

	"github.com/google/uuid"
)

const RequestIDKey = "x-request-id"
const UserIDKey = "x-user-id"

type ctxKey struct{}

type Meta struct {
	requestID string
	userID    string
}

func NewID() string {
	return uuid.NewString()
}

func New(ctx context.Context, requestID string) context.Context {
	return context.WithValue(ctx, ctxKey{}, &Meta{requestID: requestID})
}

func SetUserID(ctx context.Context, userID string) {
	if m, ok := ctx.Value(ctxKey{}).(*Meta); ok {
		m.userID = userID
	}
}

func RequestID(ctx context.Context) string {
	if m, ok := ctx.Value(ctxKey{}).(*Meta); ok {
		return m.requestID
	}
	return ""
}

func UserID(ctx context.Context) string {
	if m, ok := ctx.Value(ctxKey{}).(*Meta); ok {
		return m.userID
	}
	return ""
}
