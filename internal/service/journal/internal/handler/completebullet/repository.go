package completebullet

import (
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/adapter/postgres"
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
