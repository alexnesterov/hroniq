package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/alexnesterov/rapidlog-api/internal/pkg/logger"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal"
	"github.com/alexnesterov/rapidlog-api/internal/service/journal/config"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.Error("failed to load config", "error", err)
		os.Exit(1)
	}

	log := logger.Setup(logger.Config{
		Env:     logger.Env(cfg.Env),
		Service: "journal",
	})
	slog.SetDefault(log)

	if err := journal.Run(context.Background(), cfg, log); err != nil {
		log.Error("failed to run service", "error", err)
		os.Exit(1)
	}
}
