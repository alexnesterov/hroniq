package completebullet

import (
	"context"
	"errors"

	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/port"
	"github.com/google/uuid"
)

type Usecase struct {
	repo port.BulletRepository
}

func NewUsecase(repo port.BulletRepository) *Usecase {
	return &Usecase{repo: repo}
}

type Input struct {
	ID     uuid.UUID
	UserID uuid.UUID
}

func (uc *Usecase) Execute(ctx context.Context, in Input) (*domain.Bullet, error) {
	bullet, err := uc.repo.Get(ctx, in.ID, in.UserID)
	if err != nil {
		return nil, err
	}

	err = bullet.Complete()
	if errors.Is(err, domain.ErrBulletAlreadyCompleted) {
		return bullet, nil
	}
	if err != nil {
		return nil, err
	}

	if err := uc.repo.Save(ctx, bullet); err != nil {
		return nil, err
	}

	return bullet, nil
}
