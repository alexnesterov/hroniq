package deletebullet

import (
	"context"
	"errors"
	"log/slog"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/platform/postgres"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/platform/server"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/port"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type Repository interface {
	port.BulletRepository
}

type Handler struct {
	repo   Repository
	logger *slog.Logger
}

func NewHandler(repo Repository, logger *slog.Logger) *Handler {
	return &Handler{
		repo:   repo,
		logger: logger,
	}
}

func Setup(pool *pgxpool.Pool, logger *slog.Logger) *Handler {
	repo := postgres.NewBulletRepository(pool)
	return NewHandler(repo, logger)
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

	bullet, err := h.repo.Get(ctx, bulletID, userID)
	if errors.Is(err, domain.ErrNotFound) {
		h.logger.Warn("bullet not found", "error", err)
		return nil, status.Error(codes.NotFound, codes.NotFound.String())
	}
	if err != nil {
		h.logger.Warn("failed to get bullet", "error", err)
		return nil, status.Error(codes.Internal, codes.Internal.String())
	}

	err = bullet.Delete()
	if err != nil {
		h.logger.Warn("invalid delete bullet request", "error", err)
		return nil, status.Error(codes.InvalidArgument, err.Error())
	}

	if err := h.repo.Save(ctx, bullet); err != nil {
		h.logger.Error("failed to delete bullet", "error", err)
		return nil, status.Error(codes.Internal, codes.Internal.String())
	}

	data, err := server.ToProtoBullet(bullet)
	if err != nil {
		h.logger.Error("failed to convert bullet to proto",
			"bullet_id", bullet.ID,
			"user_id", bullet.UserID,
			"error", err,
		)
		return nil, status.Error(codes.Internal, codes.Internal.String())
	}

	return &journalv1.DeleteBulletResponse{
		Data: data,
	}, nil
}
