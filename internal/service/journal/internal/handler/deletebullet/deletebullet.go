package deletebullet

import (
	"context"
	"time"

	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/port"
	"github.com/google/uuid"
)

type Input struct {
	BulletID uuid.UUID
	UserID   uuid.UUID
}

type Output struct {
	*domain.Bullet
}

type Usecase struct {
	bulletRepo port.BulletRepository
}

func NewUsecase(bulletRepo port.BulletRepository) *Usecase {
	return &Usecase{
		bulletRepo: bulletRepo,
	}
}

func (h *Usecase) Execute(ctx context.Context, in *Input) (*Output, error) {
	bullet, err := h.bulletRepo.Get(ctx, in.BulletID, in.UserID)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	bullet.DeletedAt = &now

	if err := h.bulletRepo.Save(ctx, bullet); err != nil {
		return nil, err
	}

	return &Output{
		bullet,
	}, nil
}
