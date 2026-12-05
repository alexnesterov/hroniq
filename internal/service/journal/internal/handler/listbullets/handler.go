package listbullets

import (
	"context"
	"log/slog"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/platform/server"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type Handler struct {
	uc     *Usecase
	logger *slog.Logger
}

func NewHandler(uc *Usecase, logger *slog.Logger) *Handler {
	return &Handler{
		uc:     uc,
		logger: logger,
	}
}

func (h *Handler) Handle(ctx context.Context,
	req *journalv1.ListBulletsRequest,
) (*journalv1.ListBulletsResponse, error) {
	userID, err := uuid.Parse(req.GetUserId())
	if err != nil {
		h.logger.Warn("invalid user id", "user_id", req.GetUserId(), "error", err)
		return nil, status.Error(codes.InvalidArgument, "invalid user id")
	}

	bullets, err := h.uc.Execute(ctx, Input{UserID: userID})
	if err != nil {
		h.logger.Error("failed to list bullets", "error", err)
		return nil, status.Error(codes.Internal, "internal error")
	}

	data, err := server.ToProtoBullets(bullets)
	if err != nil {
		h.logger.Error("failed to convert bullets to proto",
			"user_id", userID,
			"error", err,
		)
		return nil, status.Error(codes.Internal, "internal error")
	}

	return &journalv1.ListBulletsResponse{
		Data: data,
	}, nil
}

func Setup(pool *pgxpool.Pool, logger *slog.Logger) *Handler {
	repo := NewRepository(pool)
	uc := NewUsecase(repo)
	return NewHandler(uc, logger)
}
