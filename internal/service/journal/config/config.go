package config

import (
	"fmt"

	"github.com/spf13/viper"
)

type Config struct {
	Env  string `mapstructure:"env"`
	DSN  string `mapstructure:"dsn"`
	Port string `mapstructure:"port"`
}

func Load() (*Config, error) {
	v := viper.New()
	v.AutomaticEnv()
	v.SetEnvPrefix("journal")

	v.SetDefault("env", "local")
	v.SetDefault("dsn", "postgres://postgres:postgres@localhost:5432/journal?sslmode=disable")
	v.SetDefault("port", 50052)

	var cfg Config
	if err := v.Unmarshal(&cfg); err != nil {
		return nil, fmt.Errorf("config: unmarshal: %w", err)
	}

	if cfg.DSN == "" {
		return nil, fmt.Errorf("config: empty database dsn")
	}
	if cfg.Port == "" {
		return nil, fmt.Errorf("config: empty grpc port")
	}

	return &cfg, nil
}
