package deletebullet

import (
	"context"
	"time"

	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/google/uuid"
)

type Input struct {
	BulletID uuid.UUID
	UserID   uuid.UUID
}

type Output struct {
	domain.Bullet
}

type Usecase struct {
	repo *Repository
}

func NewUsecase(repo *Repository) *Usecase {
	return &Usecase{
		repo: repo,
	}
}

func (h *Usecase) Execute(ctx context.Context, in Input) (Output, error) {
	bullet, err := h.repo.Get(ctx, in.BulletID, in.UserID)
	if err != nil {
		return Output{}, err
	}

	now := time.Now()
	bullet.DeletedAt = &now

	if err := h.repo.Save(ctx, bullet); err != nil {
		return Output{}, err
	}

	return Output{
		*bullet,
	}, nil
}
