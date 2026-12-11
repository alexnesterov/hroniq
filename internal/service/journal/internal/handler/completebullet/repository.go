package completebullet

import (
	"github.com/alexnesterov/hroniq/internal/service/journal/internal/adapter/postgres"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Repository struct {
	postgres.BulletRepository
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{
		*postgres.NewBulletRepository(pool),
	}
}
