package logger

import (
	"context"
	"log/slog"
	"os"

	"github.com/phsym/console-slog"
)

type ctxKey struct{}

func WithContext(ctx context.Context, log *slog.Logger) context.Context {
	return context.WithValue(ctx, ctxKey{}, log)
}

func FromContext(ctx context.Context) *slog.Logger {
	if log, ok := ctx.Value(ctxKey{}).(*slog.Logger); ok {
		return log
	}
	return slog.Default()
}

type Env string

const (
	EnvLocal      Env = "local"
	EnvProduction Env = "production"
)

type Config struct {
	Env     Env
	Service string
}

func Setup(cfg Config) *slog.Logger {
	switch cfg.Env {
	case EnvLocal, EnvProduction:
	default:
		slog.Warn("unknown logger env, falling back to production", "provided", cfg.Env)
		cfg.Env = EnvProduction
	}

	level := slog.LevelInfo
	if cfg.Env == EnvLocal {
		level = slog.LevelDebug
	}

	var handler slog.Handler
	switch cfg.Env {
	case EnvProduction:
		handler = slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
			Level: level,
		})
	default:
		handler = console.NewHandler(os.Stderr, &console.HandlerOptions{
			Level:      level,
			TimeFormat: "15:04:05.000",
			Theme:      console.NewDefaultTheme(),
		})
	}

	logger := slog.New(handler).With(
		slog.String("env", string(cfg.Env)),
	)

	if cfg.Service != "" {
		logger = logger.With(
			slog.String("service", cfg.Service),
		)
	}

	return logger
}
