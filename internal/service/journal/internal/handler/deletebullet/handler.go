package deletebullet

import (
	"context"
	"errors"
	"log/slog"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/platform/postgres"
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

func (h *Handler) Handle(ctx context.Context, req *journalv1.DeleteBulletRequest) (*journalv1.DeleteBulletResponse, error) {
	userID, err := uuid.Parse(req.GetUserId())
	if err != nil {
		h.logger.Warn("invalid user id", "user_id", req.GetUserId(), "error", err)
		return nil, status.Error(codes.InvalidArgument, "invalid user id")
	}
	bulletID, err := uuid.Parse(req.GetId())
	if err != nil {
		h.logger.Warn("invalid bullet id", "bullet_id", req.GetId(), "error", err)
		return nil, status.Error(codes.InvalidArgument, "invalid bullet id")
	}

	out, err := h.uc.Execute(ctx, &Input{
		BulletID: bulletID,
		UserID:   userID,
	})
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			h.logger.Warn("bullet not found", "error", err)
			return nil, status.Error(codes.NotFound, codes.NotFound.String())
		}
		h.logger.Error("failed to execute delete bullet usecase", "error", err)
		return nil, status.Error(codes.Internal, codes.Internal.String())
	}

	data, err := server.ToProtoBullet(out.Bullet)
	if err != nil {
		h.logger.Error("failed to convert bullet to proto",
			"bullet_id", out.ID,
			"user_id", out.UserID,
			"error", err,
		)
		return nil, status.Error(codes.Internal, codes.Internal.String())
	}

	return &journalv1.DeleteBulletResponse{
		Data: data,
	}, nil
}

func Setup(pool *pgxpool.Pool, logger *slog.Logger) *Handler {
	repo := postgres.NewBulletRepository(pool)
	uc := NewUsecase(repo)
	return NewHandler(uc, logger)
}
