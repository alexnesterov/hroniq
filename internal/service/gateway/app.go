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

	"github.com/alexnesterov/hroniq/internal/pkg/grpcx/interceptor"
	"github.com/alexnesterov/hroniq/internal/pkg/httpx"
	httpmw "github.com/alexnesterov/hroniq/internal/pkg/httpx/middleware"
	"github.com/alexnesterov/hroniq/internal/service/gateway/config"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/handler/cancelbullet"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/handler/completebullet"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/handler/createbullet"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/handler/deletebullet"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/handler/health"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/handler/listbullets"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/handler/migratebullet"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/platform/kratos"
	"github.com/alexnesterov/hroniq/internal/service/gateway/internal/platform/middleware"
	"github.com/alexnesterov/hroniq/internal/service/journal/pkg/journalgrpc"
	"github.com/alexnesterov/hroniq/web"
	"google.golang.org/grpc"
)

func Run(ctx context.Context, cfg *config.Config, log *slog.Logger) error {
	ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
	defer stop()

	kratosClient, err := kratos.NewClient(cfg.Kratos.PublicURL)
	if err != nil {
		return fmt.Errorf("kratos new client: %w", err)
	}

	kratosProxy, err := kratos.NewProxy(cfg.Kratos.PublicURL)
	if err != nil {
		return fmt.Errorf("kratos new proxy: %w", err)
	}

	journalClient, err := journalgrpc.NewClient(cfg.Journal,
		grpc.WithChainUnaryInterceptor(
			interceptor.ClientRequestID,
			interceptor.ClientUserID,
		),
	)
	if err != nil {
		return fmt.Errorf("journal new client: %w", err)
	}
	defer func() { _ = journalClient.Close() }()

	rootMux := http.NewServeMux()
	rootMux.Handle("/", web.Handler())
	health.Setup(rootMux)

	apiMux := http.NewServeMux()
	listbullets.Setup(apiMux, journalClient)
	createbullet.Setup(apiMux, journalClient)
	completebullet.Setup(apiMux, journalClient)
	cancelbullet.Setup(apiMux, journalClient)
	migratebullet.Setup(apiMux, journalClient)
	deletebullet.Setup(apiMux, journalClient)

	rootMux.Handle("/api/", httpx.Chain(apiMux,
		httpmw.Logging(log),
		middleware.Auth(kratosClient),
	))
	rootMux.Handle("/auth/", httpx.Chain(http.StripPrefix("/auth", kratosProxy),
		httpmw.Logging(log),
	))

	handler := middleware.Recovery(log)(rootMux)
	handler = httpmw.RequestID(handler)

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
