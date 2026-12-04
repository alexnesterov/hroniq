package testutil

import (
	"context"
	"fmt"
	"sync"
	"testing"

	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/adapter/postgres"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"
	tcpostgres "github.com/testcontainers/testcontainers-go/modules/postgres"
)

var (
	once     sync.Once
	pool     *pgxpool.Pool
	setupErr error
)

func GetPool(t *testing.T) *pgxpool.Pool {
	once.Do(func() {
		ctx := context.Background()

		container, err := tcpostgres.Run(ctx,
			"postgres:18",
			tcpostgres.WithDatabase("journal"),
			tcpostgres.WithUsername("journal"),
			tcpostgres.WithPassword("journal"),
			tcpostgres.BasicWaitStrategies(),
		)
		if err != nil {
			setupErr = fmt.Errorf("start container: %w", err)
			return
		}

		dsn, err := container.ConnectionString(ctx, "sslmode=disable")
		if err != nil {
			setupErr = fmt.Errorf("connection string: %w", err)
			return
		}

		if err := postgres.Migrate(dsn); err != nil {
			setupErr = fmt.Errorf("migrate: %w", err)
			return
		}

		pool, err = postgres.Connect(ctx, dsn)
		if err != nil {
			setupErr = fmt.Errorf("connect: %w", err)
			return
		}
	})

	require.NoError(t, setupErr, "failed to setup test database")
	return pool
}

func TruncateTables(t *testing.T, tables ...string) {
	t.Helper()
	if len(tables) == 0 {
		return
	}

	ctx := context.Background()
	for _, table := range tables {
		_, err := pool.Exec(ctx, fmt.Sprintf("TRUNCATE TABLE %s RESTART IDENTITY CASCADE", table))
		if err != nil {
			t.Fatalf("failed to truncate table %s: %v", table, err)
		}
	}
}
