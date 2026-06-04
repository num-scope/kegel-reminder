package config

import (
	"bufio"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

type Config struct {
	APIBind   string
	APIPort   int
	WebHost   string
	WebPort   int
	WebOrigin string
	Paths     Paths
}

func Load() (Config, error) {
	root, err := os.Getwd()
	if err != nil {
		root = "."
	}
	for filepath.Base(root) == "license-admin-server" || filepath.Base(root) == "packages" {
		root = filepath.Dir(root)
	}
	env, err := loadDotEnv(filepath.Join(root, ".env"))
	if err != nil {
		return Config{}, err
	}

	apiBind := envString(env, "LICENSE_ADMIN_API_BIND", "127.0.0.1")
	apiPort := envInt(env, "LICENSE_ADMIN_API_PORT", 17877)
	webHost := envString(env, "LICENSE_ADMIN_WEB_HOST", "127.0.0.1")
	webPort := envInt(env, "LICENSE_ADMIN_WEB_PORT", 17878)

	return Config{
		APIBind:   apiBind,
		APIPort:   apiPort,
		WebHost:   webHost,
		WebPort:   webPort,
		WebOrigin: origin(webHost, webPort),
		Paths:     ResolvePaths(root),
	}, nil
}

func loadDotEnv(path string) (map[string]string, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("缺少根目录 .env，请先复制 .env.example 为 .env")
	}
	defer file.Close()

	values := map[string]string{}
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, value, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		value = strings.Trim(strings.TrimSpace(value), `"'`)
		if key != "" {
			values[key] = value
		}
	}
	if err := scanner.Err(); err != nil {
		return nil, err
	}
	return values, nil
}

func envString(env map[string]string, key string, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	if value := strings.TrimSpace(env[key]); value != "" {
		return value
	}
	return fallback
}

func envInt(env map[string]string, key string, fallback int) int {
	if parsed := parsePositiveInt(os.Getenv(key)); parsed > 0 {
		return parsed
	}
	if parsed := parsePositiveInt(env[key]); parsed > 0 {
		return parsed
	}
	return fallback
}

func parsePositiveInt(value string) int {
	parsed, err := strconv.Atoi(strings.TrimSpace(value))
	if err != nil || parsed <= 0 {
		return 0
	}
	return parsed
}

func origin(host string, port int) string {
	return "http://" + hostForURL(host) + ":" + strconv.Itoa(port)
}

func hostForURL(host string) string {
	if host == "" || host == "0.0.0.0" || host == "::" {
		return "127.0.0.1"
	}
	return host
}
