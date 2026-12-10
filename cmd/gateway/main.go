package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/alexnesterov/rapidlog-api/internal/pkg/logger"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway"
	"github.com/alexnesterov/rapidlog-api/internal/service/gateway/config"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.Error("failed to load config", "error", err)
		os.Exit(1)
	}

	log := logger.Setup(logger.Config{
		Env:     logger.Env(cfg.Env),
		Service: "gateway",
	})
	slog.SetDefault(log)

	if err := gateway.Run(context.Background(), cfg, log); err != nil {
		log.Error("failed to run service", "error", err)
		os.Exit(1)
	}
}
