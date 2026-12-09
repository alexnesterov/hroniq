package journal

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/alexnesterov/rapidlog-api/internal/pkg/grpcx/interceptor"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/config"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/adapter/postgres"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/cancelbullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/completebullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/createbullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/deletebullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/listbullets"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/handler/migratebullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/internal/platform/server"
	"google.golang.org/grpc"
)

func Run(ctx context.Context, log *slog.Logger) error {
	ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
	defer stop()

	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("failed to load config: %w", err)
	}

	pool, err := postgres.Connect(ctx, cfg.DSN)
	if err != nil {
		return fmt.Errorf("failed to connect to database: %w", err)
	}
	defer pool.Close()

	log.Info("connected to postgres")

	if err := postgres.Migrate(cfg.DSN); err != nil {
		return fmt.Errorf("failed to run migrations: %w", err)
	}

	grpcServer := grpc.NewServer(
		grpc.UnaryInterceptor(interceptor.ServerUserID),
	)
	server.Register(grpcServer, server.Handlers{
		CreateBullet:   createbullet.Setup(pool, log),
		CancelBullet:   cancelbullet.Setup(pool, log),
		CompleteBullet: completebullet.Setup(pool, log),
		ListBullets:    listbullets.Setup(pool, log),
		MigrateBullet:  migratebullet.Setup(pool, log),
		DeleteBullet:   deletebullet.Setup(pool, log),
	})

	ln, err := net.Listen("tcp", ":"+cfg.Port)
	if err != nil {
		return fmt.Errorf("failed to listen: %w", err)
	}

	errCh := make(chan error, 1)
	go func() {
		log.Info("gRPC server listening", "port", cfg.Port)
		if err := grpcServer.Serve(ln); err != nil {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		return fmt.Errorf("failed to serve gRPC server: %w", err)
	case <-ctx.Done():
		log.Info("gRPC server shutting down")
	}

	stopped := make(chan struct{})
	go func() {
		grpcServer.GracefulStop()
		close(stopped)
	}()

	select {
	case <-stopped:
		log.Info("gRPC server stopped")
	case <-time.After(5 * time.Second):
		log.Info("gRPC server stop timed out, forcing stop")
		grpcServer.Stop()
	}

	return nil
}
