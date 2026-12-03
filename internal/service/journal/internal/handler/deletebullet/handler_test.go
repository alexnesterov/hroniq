package deletebullet_test

import (
	"context"
	"log/slog"
	"os"
	"testing"

	journalv1 "github.com/alexnesterov/rapidlog-api/api/gen/journal/v1"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/domain"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/deletebullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/platform/postgres"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/testcontainers/testcontainers-go"
	tcpostgres "github.com/testcontainers/testcontainers-go/modules/postgres"
)

var testPool *pgxpool.Pool

func run(m *testing.M) int {
	ctx := context.Background()

	container, err := tcpostgres.Run(ctx,
		"postgres:18",
		tcpostgres.WithDatabase("journal"),
		tcpostgres.WithUsername("journal"),
		tcpostgres.WithPassword("journal"),
		tcpostgres.BasicWaitStrategies(),
	)
	defer func() {
		if err := testcontainers.TerminateContainer(container); err != nil {
			slog.Error("terminate container", "err", err)
		}
	}()
	if err != nil {
		slog.Error("start container", "err", err)
		return 1
	}

	dsn, err := container.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		slog.Error("connection string", "err", err)
		return 1
	}

	if err := postgres.Migrate(dsn); err != nil {
		slog.Error("migrate", "err", err)
		return 1
	}

	testPool, err = postgres.Connect(ctx, dsn)
	if err != nil {
		slog.Error("connect", "err", err)
		return 1
	}
	defer testPool.Close()

	return m.Run()
}

func TestMain(m *testing.M) {
	os.Exit(run(m))
}

func TestHandle_DeleteOwnBullet(t *testing.T) {
	ctx := t.Context()
	repo := postgres.NewBulletRepository(testPool)

	bullet, err := domain.NewBullet(uuid.New(), domain.KindTask, "удалить меня")
	require.NoError(t, err)
	require.NoError(t, repo.Save(ctx, bullet))

	h := deletebullet.Setup(testPool, slog.New(slog.DiscardHandler))

	resp, err := h.Handle(ctx, &journalv1.DeleteBulletRequest{
		Id:     bullet.ID.String(),
		UserId: bullet.UserID.String(),
	})

	require.NoError(t, err)
	assert.Equal(t, bullet.ID.String(), resp.GetData().GetId())
	assert.NotNil(t, resp.GetData().GetDeletedAt())

	_, err = repo.Get(ctx, bullet.ID, bullet.UserID)
	assert.ErrorIs(t, err, domain.ErrNotFound)
}
