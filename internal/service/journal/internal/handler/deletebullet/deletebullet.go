package deletebullet

import (
	"context"

	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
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
	repo *Repository
}

func NewUsecase(repo *Repository) *Usecase {
	return &Usecase{
		repo: repo,
	}
}

func (uc *Usecase) Execute(ctx context.Context, in *Input) (*Output, error) {
	bullet, err := uc.repo.Get(ctx, in.BulletID, in.UserID)
	if err != nil {
		return nil, err
	}

	bullet.Delete()

	if err := uc.repo.Save(ctx, bullet); err != nil {
		return nil, err
	}

	return &Output{
		bullet,
	}, nil
}
