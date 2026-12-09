package gateway

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/alexnesterov/rapidlog-api/internal/pkg/grpcx/interceptor"
	"github.com/alexnesterov/rapidlog-api/internal/pkg/logger"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/config"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/handler/cancelbullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/handler/completebullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/handler/createbullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/handler/deletebullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/handler/health"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/handler/listbullets"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/handler/migratebullet"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/platform/kratos"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/internal/platform/middleware"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/pkg/journalgrpc"
	"github.com/alexnesterov/rapidlog-api/web"
	"google.golang.org/grpc"
)

func Run(ctx context.Context, log *slog.Logger) error {
	ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
	defer stop()

	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("failed to load config: %w", err)
	}

	kratosClient, err := kratos.NewClient(cfg.Kratos.PublicURL)
	if err != nil {
		return fmt.Errorf("kratos new client: %w", err)
	}

	kratosProxy, err := kratos.NewProxy(cfg.Kratos.PublicURL)
	if err != nil {
		return fmt.Errorf("kratos new proxy: %w", err)
	}

	journalClient, err := journalgrpc.NewClient(cfg.Journal,
		grpc.WithUnaryInterceptor(interceptor.ClientUserID),
	)
	if err != nil {
		return fmt.Errorf("journal new client: %w", err)
	}
	defer func() { _ = journalClient.Close() }()

	api := http.NewServeMux()
	listbullets.Setup(api, journalClient, log)
	createbullet.Setup(api, journalClient, log)
	completebullet.Setup(api, journalClient, log)
	cancelbullet.Setup(api, journalClient, log)
	migratebullet.Setup(api, journalClient, log)
	deletebullet.Setup(api, journalClient, log)

	router := http.NewServeMux()
	health.Setup(router)

	router.Handle("/", web.Handler())
	// публичный API Kratos на том же origin, что и SPA: cookie сессии и CSRF без CORS
	router.Handle("/auth/", http.StripPrefix("/auth", kratosProxy))

	router.Handle("/api/", middleware.Auth(kratosClient, log)(api))

	var handler http.Handler = router
	handler = logger.Middleware(log)(handler)
	handler = middleware.Recovery(log)(handler)

	server := &http.Server{
		Addr:         ":" + cfg.Port,
		Handler:      handler,
		ReadTimeout:  cfg.HTTP.ReadTimeout,
		WriteTimeout: cfg.HTTP.WriteTimeout,
		IdleTimeout:  cfg.HTTP.IdleTimeout,
	}

	errCh := make(chan error, 1)
	go func() {
		log.Info("starting server", "port", cfg.Port)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		return fmt.Errorf("failed to start server: %w", err)
	case <-ctx.Done():
		log.Info("server shutting down")
	}

	shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()

	if err := server.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("server shutdown: %w", err)
	}

	return nil
}
